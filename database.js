const sqlite3 = require('sqlite3').verbose();

// === TÊN FILE DATABASE ===
const DBSOURCE = "database.sqlite";

// === KẾT NỐI DATABASE ===
const db = new sqlite3.Database(DBSOURCE, (err) => {
  if (err) {
    console.error("❌ Lỗi khi kết nối tới cơ sở dữ liệu SQLite:", err.message);
    throw err;
  } else {
    console.log("✅ Connected to the SQLite database.");

    // Bật khóa ngoại
    db.run("PRAGMA foreign_keys = ON;", (err) => {
      if (err) console.error("⚠️ Không thể bật khóa ngoại:", err.message);
    });

    console.log("⏳ Kiểm tra và tạo bảng nếu chưa tồn tại...");

    db.serialize(() => {
      // === BẢNG TÀI KHOẢN ===
      db.run(`CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user'
      )`);

      // === BẢNG DỮ LIỆU CHUNG (KEY-VALUE) ===
      db.run(`CREATE TABLE IF NOT EXISTS generic_data (
        key TEXT PRIMARY KEY,
        value TEXT
      )`);

      // === BẢNG BÀN (GỐC) ===
      db.run(`CREATE TABLE IF NOT EXISTS ban (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ten_ban TEXT NOT NULL UNIQUE,
        loai_ban TEXT NOT NULL DEFAULT 'Thường',
        trang_thai TEXT NOT NULL DEFAULT 'Trống',
        tang INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      // === BẢNG TABLES (DÙNG ĐỂ TƯƠNG THÍCH) ===
      db.run(`CREATE TABLE IF NOT EXISTS tables (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        type TEXT NOT NULL DEFAULT 'Thường',
        status TEXT NOT NULL DEFAULT 'Trống',
        floor INTEGER NOT NULL DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);

      console.log("✅ Tất cả bảng đã được đảm bảo tồn tại.");

      // === SEED DỮ LIỆU MẪU CHO BẢNG BAN ===
      db.get("SELECT COUNT(*) AS count FROM ban", (err, row) => {
        if (err) return console.error("❌ Lỗi kiểm tra bảng ban:", err);
        if (row.count === 0) {
          const stmt = db.prepare("INSERT INTO ban (ten_ban, loai_ban, trang_thai, tang) VALUES (?,?,?,?)");
          for (let i = 1; i <= 10; i++) {
            const loai = (i === 2 || i === 5 || i === 10) ? 'VIP' : 'Thường';
            stmt.run(`Bàn ${i}`, loai, 'Trống', i <= 6 ? 1 : 2);
          }
          stmt.finalize(() => console.log("✅ Đã thêm 10 bàn mẫu vào bảng 'ban'."));
        }
      });

      // === SEED DỮ LIỆU MẪU CHO BẢNG TABLES ===
      db.get("SELECT COUNT(*) AS count FROM tables", (err, row) => {
        if (err) return console.error("❌ Lỗi kiểm tra bảng tables:", err);
        if (row.count === 0) {
          const stmt2 = db.prepare("INSERT INTO tables (name, type, status, floor) VALUES (?,?,?,?)");
          for (let i = 1; i <= 10; i++) {
            const loai = (i === 2 || i === 5 || i === 10) ? 'VIP' : 'Thường';
            stmt2.run(`Bàn ${i}`, loai, 'Trống', i <= 6 ? 1 : 2);
          }
          stmt2.finalize(() => console.log("✅ Đã thêm 10 bàn mẫu vào bảng 'tables'."));
        }
      });

      // === SEED DỮ LIỆU MẪU CHO generic_data (key: biaOxuTables) ===
      db.get("SELECT value FROM generic_data WHERE key = 'biaOxuTables'", (err, row) => {
        if (err) return console.error("❌ Lỗi kiểm tra biaOxuTables:", err);
        if (!row) {
          const tables = {};
          for (let i = 1; i <= 10; i++) {
            const loai = (i === 2 || i === 5 || i === 10) ? 'Bàn VIP' : 'Bàn thường';
            tables[i] = {
              id: i,
              name: `Bàn ${i}`,
              type: loai,
              status: 'Trống',
              startTime: null,
              products: [],
              accumulatedCost: 0,
              accumulatedTime: 0,
              adjustments: [],
              customerId: null
            };
          }

          const insertSql = `INSERT INTO generic_data (key, value) VALUES ('biaOxuTables', ?)`;
          db.run(insertSql, [JSON.stringify(tables)], function (err) {
            if (err) console.error("❌ Lỗi thêm dữ liệu biaOxuTables:", err);
            else console.log("✅ Đã thêm dữ liệu mẫu cho key 'biaOxuTables'.");
          });
        }
      });
    });
  }
});

// === XUẤT RA CHO TOÀN DỰ ÁN SỬ DỤNG ===
module.exports = db;
