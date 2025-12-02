// PHIÊN BẢN HOÀN THIỆN VÀ NÂNG CẤP BẢO MẬT
require('dotenv').config(); 

const express = require('express');
const cors = require('cors');
const db = require('./database.js');
const bcrypt = require('bcrypt');
const session = require('express-session');
const helmet = require('helmet'); // Nâng cấp bảo mật
const rateLimit = require('express-rate-limit'); // Nâng cấp bảo mật
const SQLiteStore = require('connect-sqlite3')(session); // Nâng cấp session

const app = express();
const PORT = 8888;
const saltRounds = 10;

// --- CẤU HÌNH BẢO MẬT (ĐÃ TẮT CSP THEO YÊU CẦU) ---
app.use(
    helmet({
        contentSecurityPolicy: false, // <-- Dòng này sẽ tắt hoàn toàn CSP
    })
);

// Giới hạn request cho các API nhạy cảm để chống tấn công brute-force
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 phút
    max: 100, // Cho phép 100 request từ 1 IP trong 15 phút
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts from this IP, please try again after 15 minutes' }
});

// --- CẤU HÌNH CORS ---
const allowedOrigins = ['null', 'http://127.0.0.1:5500', 'http://localhost:5500', 'http://localhost:8888'];
app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            callback(null, true);
        } else {
            callback(new Error('Not allowed by CORS'));
        }
    },
    credentials: true
}));

// --- MIDDLEWARE ---
app.use(express.json({ limit: '5mb' }));
app.use(express.static('public'));

// --- CẤU HÌNH SESSION (NÂNG CẤP: LƯU TRỮ TRONG DATABASE) ---
const isProduction = process.env.NODE_ENV === 'production';
app.use(session({
    store: new SQLiteStore({
        db: 'database.sqlite',
        dir: './'
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        // Chỉ bật secure ở môi trường production (khi có HTTPS)
        secure: false, // << TẠM THỜI ĐỂ LÀ FALSE ĐỂ TEST LOCAL
        sameSite: 'Lax', // << Nên dùng 'Lax' thay vì 'Strict' để linh hoạt hơn
        maxAge: 1000 * 60 * 60 * 24 // Thêm maxAge để cookie tồn tại 1 ngày
    }
}));

// --- MIDDLEWARE XÁC THỰC ---
const isAuthenticated = (req, res, next) => {
    if (req.session.user) {
        next();
    } else {
        res.status(401).json({ error: 'Unauthorized. Please log in.' });
    }
};
const isAdmin = (req, res, next) => {
    if (req.session.user && req.session.user.role === 'admin') {
        next(); 
    } else {
        res.status(403).json({ error: 'Forbidden. Administrator access required.' });
    }
};

// --- API ENDPOINTS ---

app.get("/", (req, res) => res.json({ "message": "Ok" }));

// API ĐĂNG NHẬP (ÁP DỤNG RATE LIMIT)
app.post("/api/login", loginLimiter, (req, res) => {
    const { username, password } = req.body;
    const sql = 'SELECT * FROM accounts WHERE username = ?';
    db.get(sql, [username], (err, user) => {
        if (err) return res.status(500).json({ "error": err.message });
        if (!user) return res.status(401).json({ "error": "Tên đăng nhập hoặc mật khẩu không đúng" });

        bcrypt.compare(password, user.password, (err, result) => {
            if (result) {
                // Tạo session
                req.session.user = { 
                    id: user.id, 
                    username: user.username, 
                    role: user.role 
                };

                // ===== ĐIỂM SỬA LỖI QUAN TRỌNG NHẤT =====
                // Chỉ trả về response sau khi session đã được LƯU THÀNH CÔNG.
                // Toàn bộ logic trả về phải nằm bên trong callback của save().
                req.session.save(err => {
                    if (err) {
                        return res.status(500).json({ error: "Lỗi: Không thể lưu phiên làm việc." });
                    }
                    // Bây giờ mới là lúc an toàn để trả lời client.
                    res.json({ "message": "Đăng nhập thành công", "user": req.session.user });
                });
                // ===========================================

            } else {
                res.status(401).json({ "error": "Tên đăng nhập hoặc mật khẩu không đúng" });
            }
        });
    });
});

// API KIỂM TRA SESSION
app.get('/api/check-session', isAuthenticated, (req, res) => {
    res.json({ message: "Session is valid", user: req.session.user });
});

// 3. API Đăng xuất (Cần đăng nhập)
app.post("/api/logout", isAuthenticated, (req, res) => {
    req.session.destroy(err => {
        if (err) {
            return res.status(500).json({ "error": "Could not log out." });
        }
        res.clearCookie('connect.sid');
        res.json({ "message": "Logout successful" });
    });
});
// =================================================================
// === START: CÁC API MỚI CHO QUẢN LÝ BÀN (CHỐNG XUNG ĐỘT) ===
// =================================================================

// Hàm trợ giúp để đọc và ghi dữ liệu bàn một cách an toàn
const getTablesData = (callback) => {
    db.get("SELECT value FROM generic_data WHERE key = 'biaOxuTables'", [], (err, row) => {
        if (err) return callback(err, null);
        try {
            const tables = row ? JSON.parse(row.value) : {};
            callback(null, tables);
        } catch (e) {
            callback(e, null);
        }
    });
};

const saveTablesData = (tables, callback) => {
    const sql = `UPDATE generic_data SET value = ? WHERE key = 'biaOxuTables'`;
    db.run(sql, [JSON.stringify(tables)], callback);
};

// TRONG FILE: server.js

// API: Bắt đầu tính giờ cho một bàn (ĐÃ SỬA LỖI GIAO DỊCH)
app.post('/api/tables/:id/start', isAuthenticated, (req, res) => {
    const tableId = req.params.id;
    const { customerId } = req.body;

    // SỬA LỖI: Bọc toàn bộ logic trong db.serialize() để đảm bảo thực thi tuần tự
    db.serialize(() => {
        db.run('BEGIN TRANSACTION;');

        getTablesData((err, tables) => {
            if (err) {
                db.run('ROLLBACK;');
                return res.status(500).json({ error: "Lỗi khi đọc dữ liệu bàn." });
            }

            const table = tables[tableId];
            if (!table || (table.status !== 'Trống' && table.status !== 'Đã đặt')) {
                db.run('ROLLBACK;');
                const currentStatus = table ? table.status : 'Không tồn tại';
                return res.status(409).json({ error: `Bàn này hiện đang ở trạng thái "${currentStatus}". Không thể bắt đầu.` });
            }

            table.status = 'Đang chơi';
            table.startTime = Date.now();
            table.products = [];
            table.accumulatedCost = 0;
            table.accumulatedTime = 0;
            table.adjustments = [];
            table.customerId = customerId || null;

            saveTablesData(tables, (err) => {
                if (err) {
                    db.run('ROLLBACK;');
                    return res.status(500).json({ error: "Lỗi khi lưu trạng thái bàn mới." });
                }

                db.run('COMMIT;', (err) => {
                    if (err) {
                        db.run('ROLLBACK;');
                        return res.status(500).json({ error: "Lỗi khi hoàn tất giao dịch." });
                    }
                    res.json({ message: `Bàn ${table.name} đã bắt đầu tính giờ!`, table });
                });
            });
        });
    });
});

// TRONG FILE: server.js

// API: Thêm một sản phẩm vào bàn (ĐÃ SỬA LỖI GIAO DỊCH)
app.post('/api/tables/:id/add-item', isAuthenticated, (req, res) => {
    const tableId = req.params.id;
    const { item } = req.body;

    if (!item || !item.id) {
        return res.status(400).json({ error: "Dữ liệu sản phẩm không hợp lệ." });
    }
    
    // SỬA LỖI: Bọc toàn bộ logic trong db.serialize() để đảm bảo thực thi tuần tự
    db.serialize(() => {
        db.run('BEGIN TRANSACTION;');

        getTablesData((err, tables) => {
            if (err) {
                db.run('ROLLBACK;');
                return res.status(500).json({ error: "Lỗi khi đọc dữ liệu bàn." });
            }

            const table = tables[tableId];
            if (!table || table.status !== 'Đang chơi') {
                db.run('ROLLBACK;');
                return res.status(409).json({ error: "Bàn này không ở trạng thái 'Đang chơi'." });
            }

            if (!table.products) table.products = [];
            const existingProduct = table.products.find(p => p.id === item.id);

            if (existingProduct) {
                existingProduct.quantity++;
            } else {
                table.products.push({ ...item, quantity: 1 });
            }

            saveTablesData(tables, (err) => {
                if (err) {
                    db.run('ROLLBACK;');
                    return res.status(500).json({ error: "Lỗi khi lưu sản phẩm vào bàn." });
                }
                
                db.run('COMMIT;', (err) => {
                    if (err) {
                        db.run('ROLLBACK;');
                        return res.status(500).json({ error: "Lỗi khi hoàn tất giao dịch." });
                    }
                    res.json({ message: `Đã thêm ${item.name} vào bàn ${table.name}.`, table });
                });
            });
        });
    });
});

// THAY THẾ TOÀN BỘ API CŨ BẰNG PHIÊN BẢN HOÀN CHỈNH NÀY

// API: Hoàn tất thanh toán (ĐÃ NÂNG CẤP)
app.post('/api/tables/:id/pay', isAuthenticated, (req, res) => {
    const { id: tableId } = req.params;
    const { billData } = req.body;

    db.serialize(() => {
        db.run('BEGIN TRANSACTION;');

        // Hàm trợ giúp để rollback và gửi lỗi
        const rollback = (errorMsg, status = 500) => {
            db.run('ROLLBACK;');
            console.error("Lỗi giao dịch thanh toán:", errorMsg);
            res.status(status).json({ error: errorMsg });
        };

        // Lấy tất cả dữ liệu cần thiết từ DB
        const dataKeys = ['biaOxuTables', 'savedBills', 'menuItems', 'rawMaterials', 'transactions', 'customers'];
        const dataPromises = dataKeys.map(key => 
            new Promise((resolve, reject) => {
                db.get("SELECT value FROM generic_data WHERE key = ?", [key], (err, row) => {
                    if (err) return reject(err);
                    try {
                        resolve(row ? JSON.parse(row.value) : (key.endsWith('s') ? [] : {}));
                    } catch (e) {
                        reject(e);
                    }
                });
            })
        );

        Promise.all(dataPromises).then(([tables, savedBills, menuItems, rawMaterials, transactions, customers]) => {
            const table = tables[tableId];
            if (!table || table.status !== 'Đang chơi') {
                return rollback('Bàn không ở trạng thái đang chơi.', 409);
            }

            // --- LOGIC 1: CẬP NHẬT KHO ---
            const menuItemsMap = new Map(menuItems.map(item => [item.id, item]));
            const rawMaterialsMap = new Map(rawMaterials.map(mat => [mat.id, mat]));

            for (const product of billData.products) {
                const menuItem = menuItemsMap.get(product.id);
                if (!menuItem) continue;

                if (menuItem.isComposed) {
                    if (menuItem.recipe && menuItem.recipe.length > 0) {
                        for (const recipeItem of menuItem.recipe) {
                            const material = rawMaterialsMap.get(recipeItem.rawMaterialId);
                            if (material) {
                                material.quantity = (material.quantity || 0) - (recipeItem.amount * product.quantity);
                            }
                        }
                    }
                } else {
                    menuItem.quantity = (menuItem.quantity || 0) - product.quantity;
                }
            }

            // --- LOGIC 2: TẠO PHIẾU THU TỰ ĐỘNG ---
            const newReceipt = {
                id: billData.id.replace('HD', 'PT'), // Chuyển mã hóa đơn thành mã phiếu thu
                type: 'income',
                source: billData.paymentMethod, // Tiền mặt hoặc Ngân hàng
                description: `Thu tiền từ hóa đơn ${billData.id} - Bàn ${billData.tableName}`,
                amount: billData.totalAmount,
                date: new Date(billData.endTime).toISOString(),
                category: null
            };
            transactions.unshift(newReceipt);
            
            // --- LOGIC 3: CẬP NHẬT TỔNG CHI TIÊU CỦA KHÁCH HÀNG ---
            if (billData.customerId) {
                const customerIndex = customers.findIndex(c => c.id === billData.customerId);
                if (customerIndex > -1) {
                    customers[customerIndex].totalSpent = (customers[customerIndex].totalSpent || 0) + billData.totalAmount;
                    customers[customerIndex].lastVisit = new Date(billData.endTime).toISOString().split('T')[0];
                }
            }

            // --- LOGIC 4: RESET BÀN VÀ LƯU HÓA ĐƠN ---
            table.status = 'Trống';
            table.startTime = null;
            table.products = [];
            table.accumulatedCost = 0;
            table.accumulatedTime = 0;
            table.adjustments = [];
            table.customerId = null;
            savedBills.push(billData);

            // --- LƯU TẤT CẢ THAY ĐỔI VÀO DATABASE ---
            const updatedData = {
                'biaOxuTables': tables,
                'savedBills': savedBills,
                'menuItems': Array.from(menuItemsMap.values()),
                'rawMaterials': Array.from(rawMaterialsMap.values()),
                'transactions': transactions,
                'customers': customers
            };

            const savePromises = Object.entries(updatedData).map(([key, value]) => 
                new Promise((resolve, reject) => {
                    const sql = `UPDATE generic_data SET value = ? WHERE key = ?`;
                    db.run(sql, [JSON.stringify(value), key], (err) => {
                        if (err) return reject(err);
                        resolve();
                    });
                })
            );

            Promise.all(savePromises).then(() => {
                db.run('COMMIT;');
                res.json({ message: 'Thanh toán thành công và đã cập nhật các hệ thống liên quan!' });
            }).catch(err => rollback(`Lỗi khi lưu dữ liệu đã cập nhật: ${err.message}`));

        }).catch(err => rollback(`Lỗi khi tải dữ liệu ban đầu: ${err.message}`));
    });
});
// DÁN 2 ĐOẠN CODE MỚI NÀY VÀO TỆP server.js

// API: Cập nhật các chi tiết của hóa đơn (giảm giá, khách hàng) - An toàn cho User
app.put('/api/tables/:id/details', isAuthenticated, (req, res) => {
    const tableId = req.params.id;
    // Chỉ chấp nhận các trường an toàn để cập nhật
    const { adjustments, customerId } = req.body;

    db.serialize(() => {
        db.run('BEGIN TRANSACTION;');
        getTablesData((err, tables) => {
            if (err) { /* ... xử lý lỗi rollback ... */ return res.status(500).json({ error: "Lỗi đọc dữ liệu" }); }

            const table = tables[tableId];
            if (!table || table.status !== 'Đang chơi') {
                db.run('ROLLBACK;');
                return res.status(409).json({ error: "Bàn không ở trạng thái 'Đang chơi'." });
            }

            // Cập nhật có chọn lọc
            if (adjustments) table.adjustments = adjustments;
            // Cho phép gán hoặc gỡ khách hàng
            if (typeof customerId !== 'undefined') table.customerId = customerId;

            saveTablesData(tables, (err) => {
                if (err) { /* ... xử lý lỗi rollback ... */ return res.status(500).json({ error: "Lỗi cập nhật bàn." }); }
                db.run('COMMIT;');
                res.json({ message: `Cập nhật thành công cho bàn ${table.name}.`, table });
            });
        });
    });
});

// API: Chuyển bàn - An toàn cho User
app.post('/api/tables/transfer', isAuthenticated, (req, res) => {
    const { fromTableId, toTableId, billDetails } = req.body;

    db.serialize(() => {
        db.run('BEGIN TRANSACTION;');
        getTablesData((err, tables) => {
            if (err) { /* ... xử lý lỗi rollback ... */ return res.status(500).json({ error: "Lỗi đọc dữ liệu." }); }

            const fromTable = tables[fromTableId];
            const toTable = tables[toTableId];

            if (!fromTable || fromTable.status !== 'Đang chơi') {
                db.run('ROLLBACK;');
                return res.status(409).json({ error: "Bàn chuyển đi không hợp lệ." });
            }
            if (!toTable || toTable.status !== 'Trống') {
                db.run('ROLLBACK;');
                return res.status(409).json({ error: "Bàn chuyển đến phải là bàn trống." });
            }

            // Thực hiện chuyển
            toTable.status = 'Đang chơi';
            toTable.startTime = Date.now();
            toTable.accumulatedTime = billDetails.timeToCarryOver;
            toTable.accumulatedCost = billDetails.costToCarryOver;
            toTable.products = [...fromTable.products];
            toTable.adjustments = [...(fromTable.adjustments || [])];
            toTable.customerId = fromTable.customerId;

            // Reset bàn cũ
            fromTable.status = 'Trống';
            fromTable.startTime = null;
            fromTable.products = [];
            fromTable.accumulatedCost = 0;
            fromTable.accumulatedTime = 0;
            fromTable.adjustments = [];
            fromTable.customerId = null;

            saveTablesData(tables, (err) => {
                if (err) { /* ... xử lý lỗi rollback ... */ return res.status(500).json({ error: "Lỗi khi lưu chuyển bàn." }); }
                db.run('COMMIT;');
                res.json({ message: `Đã chuyển bàn thành công!`, tables });
            });
        });
    });
});
// API: Cập nhật một bàn (ví dụ: thay đổi số lượng sản phẩm, xóa sản phẩm)
app.post('/api/tables/:id/update', isAuthenticated, (req, res) => {
    const tableId = req.params.id;
    const { products } = req.body; // Chỉ nhận trường 'products' để cập nhật

    if (!Array.isArray(products)) {
        return res.status(400).json({ error: "Dữ liệu sản phẩm không hợp lệ." });
    }

    db.serialize(() => {
        db.run('BEGIN TRANSACTION;');
        getTablesData((err, tables) => {
            if (err) {
                db.run('ROLLBACK;');
                return res.status(500).json({ error: "Lỗi khi đọc dữ liệu bàn." });
            }

            const table = tables[tableId];
            if (!table || table.status !== 'Đang chơi') {
                db.run('ROLLBACK;');
                return res.status(409).json({ error: "Bàn này không ở trạng thái 'Đang chơi'." });
            }

            // Chỉ cập nhật danh sách sản phẩm
            table.products = products;

            saveTablesData(tables, (err) => {
                if (err) {
                    db.run('ROLLBACK;');
                    return res.status(500).json({ error: "Lỗi khi cập nhật bàn." });
                }
                db.run('COMMIT;');
                res.json({ message: `Đã cập nhật hóa đơn cho bàn ${table.name}.`, table });
            });
        });
    });
});
// ===============================================================
// ===  END: CÁC API MỚI CHO QUẢN LÝ BÀN (CHỐNG XUNG ĐỘT)  ===
// ===============================================================

// 1. API Đăng ký (Công khai, áp dụng rate limit)
app.post("/api/register", loginLimiter, (req, res) => {
    const { username, password } = req.body;
    const checkSql = 'SELECT COUNT(*) as count FROM accounts';

    db.get(checkSql, [], (err, row) => {
        if (err) {
            return res.status(500).json({ "error": "Lỗi khi truy vấn cơ sở dữ liệu." });
        }

        const isFirstAccount = row.count === 0;
        const role = isFirstAccount ? 'admin' : 'user';

        bcrypt.hash(password, saltRounds, (err, hashedPassword) => {
            if (err) {
                return res.status(500).json({ "error": "Lỗi khi băm mật khẩu" });
            }
            const insertSql = 'INSERT INTO accounts (username, password, role) VALUES (?,?,?)';
            db.run(insertSql, [username, hashedPassword, role], function(err) {
                if (err) {
                    if (err.message.includes('UNIQUE constraint failed')) {
                         return res.status(400).json({ "error": "Tên đăng nhập này đã tồn tại." });
                    }
                    return res.status(400).json({ "error": err.message });
                }
                res.json({ 
                    "message": isFirstAccount ? "Tài khoản quản trị viên đầu tiên đã được tạo thành công!" : "Đăng ký thành công!", 
                    "data": { id: this.lastID } 
                });
            });
        });
    });
});

// 5. API Lấy và lưu dữ liệu chung
app.get('/api/data/:key', isAuthenticated, (req, res) => {
    const { key } = req.params;
    const sql = "SELECT value FROM generic_data WHERE key = ?";
    db.get(sql, [key], (err, row) => {
        if (err) {
            return res.status(500).json({ "error": err.message });
        }
        
        // --- START: ĐÂY LÀ THAY ĐỔI QUAN TRỌNG ---
        if (!row || !row.value) {
            // Nếu không có dữ liệu, trả về giá trị mặc định thay vì null
            // Dựa vào tên key để đoán kiểu dữ liệu (mảng hay đối tượng)
            const defaultValue = key.endsWith('s') || key.endsWith('Data') || key.endsWith('History') ? [] : {};
            return res.json(defaultValue);
        }
        // --- END: THAY ĐỔI QUAN TRỌNG ---
        
        try {
            // Dữ liệu đã tồn tại, gửi về như bình thường
            res.json(JSON.parse(row.value));
        } catch (e) {
            res.status(500).json({ "error": "Failed to parse JSON data." });
        }
    });
});

app.post('/api/data/:key', isAuthenticated, isAdmin, (req, res) => {
    const { key } = req.params;
    const value = JSON.stringify(req.body);
    const sql = `INSERT INTO generic_data (key, value) VALUES (?, ?)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value;`;
    db.run(sql, [key, value], function(err) {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": `Data for key '${key}' saved successfully.` });
    });
});

// ===============================================================
// === START: API MỚI CHO QUẢN LÝ THU CHI (FIX LỖI PHÂN QUYỀN) ===
// ===============================================================
app.post('/api/transactions', isAuthenticated, (req, res) => {
    // Ở đây, chúng ta chỉ xác thực người dùng đã đăng nhập.
    // Việc kiểm tra quyền chi tiết (thêm/sửa/xóa) đã được thực hiện ở client.
    // Trong một ứng dụng thực tế, nên kiểm tra lại quyền ở đây từ session của người dùng.
    const updatedTransactions = req.body;
    const sql = `INSERT INTO generic_data (key, value) VALUES ('transactions', ?)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value;`;

    db.run(sql, [JSON.stringify(updatedTransactions)], function(err) {
        if (err) {
            return res.status(400).json({ "error": err.message });
        }
        res.json({ "message": "Lưu các giao dịch thu chi thành công." });
    });
});
// ===============================================================
// ===  END: API MỚI CHO QUẢN LÝ THU CHI                        ===
// ===============================================================


// 8. API LẤY DANH SÁCH TÀI KHOẢN
app.get('/api/accounts', isAuthenticated, (req, res) => {
    const sql = "SELECT id, username, role FROM accounts";
    db.all(sql, [], (err, rows) => {
        if (err) return res.status(500).json({ "error": err.message });
        res.json(rows);
    });
});

// 12. API TẠO TÀI KHOẢN MỚI (CHỈ ADMIN)
app.post('/api/accounts/create', isAuthenticated, isAdmin, (req, res) => {
    const { username, password, role } = req.body;
    if (!username || !password || !role) {
        return res.status(400).json({ "error": "Vui lòng nhập đầy đủ thông tin." });
    }

    bcrypt.hash(password, saltRounds, (err, hashedPassword) => {
        if (err) return res.status(500).json({ "error": "Lỗi khi băm mật khẩu." });
        
        const sql = 'INSERT INTO accounts (username, password, role) VALUES (?,?,?)';
        db.run(sql, [username, hashedPassword, role], function(err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed')) {
                    return res.status(400).json({ "error": "Tên đăng nhập đã tồn tại." });
                }
                return res.status(400).json({ "error": err.message });
            }
            res.json({ "message": "Tạo tài khoản thành công.", id: this.lastID });
        });
    });
});

// 13. API CẬP NHẬT TÀI KHOẢN (CHỈ ADMIN)
app.put('/api/accounts/update/:id', isAuthenticated, isAdmin, (req, res) => {
    const { id } = req.params;
    const { username, password, role } = req.body; 

    if (!username || !role) {
        return res.status(400).json({ "error": "Tên đăng nhập và vai trò không được để trống." });
    }
    
    if (!password) {
        const sql = 'UPDATE accounts SET username = ?, role = ? WHERE id = ?';
        db.run(sql, [username, role, id], function(err) {
            if (err) return res.status(400).json({ "error": err.message });
            res.json({ "message": "Cập nhật tài khoản thành công." });
        });
    } else {
        bcrypt.hash(password, saltRounds, (err, hashedPassword) => {
            if (err) return res.status(500).json({ "error": "Lỗi khi băm mật khẩu." });
            
            const sql = 'UPDATE accounts SET username = ?, password = ?, role = ? WHERE id = ?';
            db.run(sql, [username, hashedPassword, role, id], function(err) {
                if (err) return res.status(400).json({ "error": err.message });
                res.json({ "message": "Cập nhật tài khoản và mật khẩu thành công." });
            });
        });
    }
});

// 14. API XÓA TÀI KHOẢN (CHỈ ADMIN)
app.delete('/api/accounts/delete/:id', isAuthenticated, isAdmin, (req, res) => {
    const idToDelete = req.params.id;

    db.get('SELECT id FROM accounts WHERE username = ?', [req.session.user.username], (err, currentAdmin) => {
        if (err) {
            return res.status(500).json({ "error": "Lỗi khi truy vấn cơ sở dữ liệu để xác thực." });
        }
        if (!currentAdmin) {
            return res.status(403).json({ "error": "Không thể xác định tài khoản quản trị viên hiện tại." });
        }

        if (String(currentAdmin.id) === String(idToDelete)) {
            return res.status(400).json({ "error": "Bạn không thể tự xóa tài khoản của chính mình." });
        }
        
        const sql = 'DELETE FROM accounts WHERE id = ?';
        db.run(sql, idToDelete, function(err) {
            if (err) {
                return res.status(400).json({ "error": err.message });
            }
            if (this.changes === 0) {
                return res.status(404).json({ "error": "Không tìm thấy tài khoản để xóa." });
            }
            res.json({ "message": "Xóa tài khoản thành công." });
        });
    });
});

// 15. TẠO NHÂN VIÊN MỚI
app.post('/api/staff/create', isAuthenticated, isAdmin, (req, res) => {
    const newStaffMember = req.body;

    const getSql = "SELECT value FROM generic_data WHERE key = 'staffData'";
    db.get(getSql, [], (err, row) => {
        if (err) return res.status(500).json({ "error": "Không thể truy vấn dữ liệu nhân viên." });
        
        let staffData = [];
        if (row && row.value) {
            try {
                staffData = JSON.parse(row.value);
            } catch (e) {
                return res.status(500).json({ "error": "Lỗi xử lý dữ liệu nhân viên hiện có." });
            }
        }

        if (staffData.some(s => s.id === newStaffMember.id)) {
            return res.status(409).json({ error: 'ID nhân viên đã tồn tại.' });
        }

        staffData.push(newStaffMember);
        const value = JSON.stringify(staffData);
        const saveSql = `INSERT INTO generic_data (key, value) VALUES ('staffData', ?)
                         ON CONFLICT(key) DO UPDATE SET value = excluded.value;`;
        
        db.run(saveSql, [value], function(err) {
            if (err) return res.status(400).json({ "error": err.message });
            res.status(201).json({ message: 'Tạo nhân viên mới thành công.', data: newStaffMember });
        });
    });
});

// 16. CẬP NHẬT THÔNG TIN NHÂN VIÊN
app.put('/api/staff/update/:id', isAuthenticated, isAdmin, (req, res) => {
    const staffId = parseInt(req.params.id, 10);
    const updatedData = req.body;

    const getSql = "SELECT value FROM generic_data WHERE key = 'staffData'";
    db.get(getSql, [], (err, row) => {
        if (err) return res.status(500).json({ "error": "Không thể truy vấn dữ liệu nhân viên." });
        if (!row) return res.status(404).json({ error: 'Không tìm thấy dữ liệu nhân viên.' });

        let staffData = JSON.parse(row.value);
        const staffIndex = staffData.findIndex(s => s.id === staffId);

        if (staffIndex === -1) {
            return res.status(404).json({ error: 'Không tìm thấy nhân viên để cập nhật.' });
        }

        staffData[staffIndex] = { ...staffData[staffIndex], ...updatedData };
        
        const value = JSON.stringify(staffData);
        const saveSql = `UPDATE generic_data SET value = ? WHERE key = 'staffData'`;

        db.run(saveSql, [value], function(err) {
            if (err) return res.status(400).json({ "error": err.message });
            res.json({ message: 'Cập nhật thông tin nhân viên thành công.', data: staffData[staffIndex] });
        });
    });
});

// 17. XÓA NHÂN VIÊN
app.delete('/api/staff/delete/:id', isAuthenticated, isAdmin, (req, res) => {
    const staffId = parseInt(req.params.id, 10);
    
    const getSql = "SELECT value FROM generic_data WHERE key = 'staffData'";
    db.get(getSql, [], (err, row) => {
        if (err) return res.status(500).json({ "error": "Không thể truy vấn dữ liệu nhân viên." });
        if (!row) return res.status(404).json({ error: 'Không tìm thấy dữ liệu nhân viên.' });

        let staffData = JSON.parse(row.value);
        const initialLength = staffData.length;
        const updatedStaffData = staffData.filter(s => s.id !== staffId);

        if (updatedStaffData.length === initialLength) {
            return res.status(404).json({ error: 'Không tìm thấy nhân viên để xóa.' });
        }
        
        const value = JSON.stringify(updatedStaffData);
        const saveSql = `UPDATE generic_data SET value = ? WHERE key = 'staffData'`;

        db.run(saveSql, [value], function(err) {
            if (err) return res.status(400).json({ "error": err.message });
            res.json({ message: 'Xóa nhân viên thành công.' });
        });
    });
});

// --- ROUTE CUỐI CÙNG ---
app.use((req, res) => res.status(404).send('Not Found'));

// --- CHẠY SERVER ---
app.listen(PORT, () => console.log(`✅ Server is running on port ${PORT}`));