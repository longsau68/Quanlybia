const API_BASE_URL = 'http://localhost:8888/api'; 

// --- THAY ĐỔI MỚI: Kênh giao tiếp giữa các tab ---
// Kênh này sẽ thông báo cho các tab khác khi dữ liệu thay đổi.
const dataUpdateChannel = new BroadcastChannel('bida_data_update');

/**
 * Hàm trợ giúp để tạo các tùy chọn cho lệnh fetch một cách nhất quán.
 * @param {string} method - Phương thức HTTP (ví dụ: 'GET', 'POST').
 * @param {object|null} body - Đối tượng nội dung để gửi đi.
 * @returns {object} - Đối tượng tùy chọn cho fetch.
 */
function fetchOptions(method = 'GET', body = null) {
    const options = {
        method: method,
        headers: {
            'Content-Type': 'application/json',
        },
        credentials: 'include' // Rất quan trọng để gửi kèm cookie session
    };
    if (body) {
        options.body = JSON.stringify(body);
    }
    return options;
}

const DataService = {
    // ==========================================================
    // KHỐI XÁC THỰC & SESSION
    // ==========================================================
    async login(username, password) {
        const response = await fetch(`${API_BASE_URL}/login`, fetchOptions('POST', { username, password }));
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || 'Đăng nhập thất bại');
        }
        return data;
    },

    async logout() {
        await fetch(`${API_BASE_URL}/logout`, fetchOptions('POST'));
        this.clearCache(); // Xóa cache khi đăng xuất
    },
    
    async checkSession() {
        const response = await fetch(`${API_BASE_URL}/check-session`, fetchOptions());
        if (!response.ok) {
           throw new Error('Phiên không hợp lệ');
        }
        return await response.json();
    },
    async register(username, password) {
        // Server sẽ tự quyết định vai trò mặc định khi tạo tài khoản mới
        const response = await fetch(`${API_BASE_URL}/register`, fetchOptions('POST', { username, password }));
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || 'Đăng ký thất bại');
        }
        return data;
    },

    // ==========================================================
    // KHỐI LÕI: HÀM GET/SAVE DỮ LIỆU VỚI CACHING
    // ==========================================================
    async getData(key) {
        const cacheKey = `cache_${key}`;
        const cachedData = sessionStorage.getItem(cacheKey);

        if (cachedData) {
            // console.log(`[CACHE] Lấy dữ liệu từ cache cho: ${key}`);
            return JSON.parse(cachedData);
        }

        // console.log(`[API] Gọi API để lấy dữ liệu cho: ${key}`);
        const response = await fetch(`${API_BASE_URL}/data/${key}`, fetchOptions());
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || `Không thể tải dữ liệu cho: ${key}`);
        }
        const data = await response.json();
        sessionStorage.setItem(cacheKey, JSON.stringify(data)); // Lưu vào cache
        return data;
    },

    async saveData(key, data) {
        const cacheKey = `cache_${key}`;
        const response = await fetch(`${API_BASE_URL}/data/${key}`, fetchOptions('POST', data));
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || `Không thể lưu dữ liệu cho: ${key}`);
        }
        // Sau khi lưu thành công, cập nhật cache với dữ liệu mới
        sessionStorage.setItem(cacheKey, JSON.stringify(data));
        
        // --- THAY ĐỔI MỚI: Gửi tín hiệu cập nhật ---
        // Thông báo cho các tab khác biết rằng dữ liệu của key này đã thay đổi.
        console.log(`[Broadcast] Gửi tín hiệu cập nhật cho key: ${key}`);
        dataUpdateChannel.postMessage({ type: 'data-changed', key: key });

        return response.json();
    },

    // Xóa toàn bộ cache
    clearCache() {
        for (let i = 0; i < sessionStorage.length; i++) {
            const key = sessionStorage.key(i);
            if (key.startsWith('cache_')) {
                sessionStorage.removeItem(key);
            }
        }
        console.log("Toàn bộ cache đã được xóa.");
    },
    
    // Xóa một key cache cụ thể
    clearCacheByKey(key) {
        const cacheKey = `cache_${key}`;
        sessionStorage.removeItem(cacheKey);
        console.log(`Cache cho key '${key}' đã được xóa.`);
    },

    // ==========================================================
    // KHỐI QUẢN LÝ TÀI KHOẢN (AN TOÀN)
    // ==========================================================
    async getAccounts() {
        const response = await fetch(`${API_BASE_URL}/accounts`, fetchOptions());
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Không thể tải danh sách tài khoản.');
        }
        return response.json();
    },
    
    async createAccount(accountData) {
        const response = await fetch(`${API_BASE_URL}/accounts/create`, fetchOptions('POST', accountData));
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Không thể tạo tài khoản.');
        return data;
    },

    async updateAccount(accountId, accountData) {
        const response = await fetch(`${API_BASE_URL}/accounts/update/${accountId}`, fetchOptions('PUT', accountData));
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Không thể cập nhật tài khoản.');
        return data;
    },

    async deleteAccount(accountId) {
        const response = await fetch(`${API_BASE_URL}/accounts/delete/${accountId}`, fetchOptions('DELETE'));
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Không thể xóa tài khoản.');
        return data;
    },
    
    // ==========================================================
    // KHỐI DỮ LIỆU CỦA CÁC CHỨC NĂNG
    // Các hàm này giờ sẽ tự động sử dụng getData và saveData đã được tối ưu
    // ==========================================================

    // -- Dữ liệu trang Quản lý Bàn --
    async getTables() { return this.getData('biaOxuTables'); },
    async saveTables(data) { return this.saveData('biaOxuTables', data); },
    // === CÁC HÀM MỚI, CHUYÊN BIỆT CHO BÀN (CHỐNG XUNG ĐỘT) ===
    async startTable(tableId, customerId = null) {
        const response = await fetch(`${API_BASE_URL}/tables/${tableId}/start`, fetchOptions('POST', { customerId }));
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Không thể bắt đầu tính giờ.');
        
        // Quan trọng: Xóa cache cũ để đảm bảo các lần gọi sau sẽ lấy dữ liệu mới nhất từ server
        this.clearCacheByKey('biaOxuTables');
        
        // Gửi tín hiệu cho các tab khác trên cùng trình duyệt
        dataUpdateChannel.postMessage({ type: 'data-changed', key: 'biaOxuTables' });

        return data; // Trả về dữ liệu bàn đã được cập nhật từ server
    },

    async addItemToTable(tableId, item) {
        const response = await fetch(`${API_BASE_URL}/tables/${tableId}/add-item`, fetchOptions('POST', { item }));
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Không thể thêm món.');

        this.clearCacheByKey('biaOxuTables');
        dataUpdateChannel.postMessage({ type: 'data-changed', key: 'biaOxuTables' });
        return data;
    },
    // THÊM HÀM MỚI NÀY VÀO SAU HÀM addItemToTable

async updateTableProducts(tableId, products) {
    const response = await fetch(`${API_BASE_URL}/tables/${tableId}/update`, fetchOptions('POST', { products }));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Không thể cập nhật hóa đơn.');

    this.clearCacheByKey('biaOxuTables');
    dataUpdateChannel.postMessage({ type: 'data-changed', key: 'biaOxuTables' });
    return data;
},

async updateBillDetails(tableId, details) {
    const response = await fetch(`${API_BASE_URL}/tables/${tableId}/details`, fetchOptions('PUT', details));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Không thể cập nhật chi tiết hóa đơn.');

    this.clearCacheByKey('biaOxuTables');
    dataUpdateChannel.postMessage({ type: 'data-changed', key: 'biaOxuTables' });
    return data;
},

async transferTable(fromTableId, toTableId, billDetails) {
    const response = await fetch(`${API_BASE_URL}/tables/transfer`, fetchOptions('POST', { fromTableId, toTableId, billDetails }));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Không thể chuyển bàn.');

    this.clearCacheByKey('biaOxuTables');
    dataUpdateChannel.postMessage({ type: 'data-changed', key: 'biaOxuTables' });
    return data;
},
    
    async processPayment(tableId, billData) {
        const response = await fetch(`${API_BASE_URL}/tables/${tableId}/pay`, fetchOptions('POST', { billData }));
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Thanh toán thất bại.');

        // Xóa cache của tất cả các dữ liệu có thể đã thay đổi
        this.clearCacheByKey('biaOxuTables');
        this.clearCacheByKey('savedBills');
        this.clearCacheByKey('menuItems'); // Vì kho đã bị trừ
        this.clearCacheByKey('rawMaterials');
        this.clearCacheByKey('transactions');
        this.clearCacheByKey('customers'); // Vì điểm/chi tiêu của khách hàng đã thay đổi
        
        // Gửi tín hiệu cho các tab khác biết có nhiều dữ liệu đã thay đổi
        dataUpdateChannel.postMessage({ type: 'data-changed', key: 'multiple' });

        return data;
    },
    // ===============================================================
    async getSavedBills() { return this.getData('savedBills'); },
    async saveSavedBills(data) { return this.saveData('savedBills', data); },
    
    async getBookings() { return this.getData('biaOxuBookings'); },
    async saveBookings(data) { return this.saveData('biaOxuBookings', data); },

    async getZones() { return this.getData('zones'); },
    async saveZones(data) { return this.saveData('zones', data); },

    // -- Dữ liệu trang Quản lý Kho --
    async getMenuItems() { return this.getData('menuItems'); },
    async saveMenuItems(data) { return this.saveData('menuItems', data); },

    async getRawMaterials() { return this.getData('rawMaterials'); },
    async saveRawMaterials(data) { return this.saveData('rawMaterials', data); },

    async getCrudHistory() { return this.getData('crudHistory'); },
    async saveCrudHistory(data) { return this.saveData('crudHistory', data); },
    
    async getStockInHistory() { return this.getData('stockInHistory'); },
    async saveStockInHistory(data) { return this.saveData('stockInHistory', data); },

    // -- Dữ liệu trang Quản lý Thu-Chi --
    async getTransactions() { return this.getData('transactions'); },
    async saveTransactions(data) {
        const response = await fetch(`${API_BASE_URL}/transactions`, fetchOptions('POST', data));
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || `Không thể lưu dữ liệu thu-chi.`);
        }
        // After saving, update cache and notify other tabs
        sessionStorage.setItem('cache_transactions', JSON.stringify(data));
        console.log(`[Broadcast] Gửi tín hiệu cập nhật cho key: transactions`);
        dataUpdateChannel.postMessage({ type: 'data-changed', key: 'transactions' });
        return response.json();
    },

    async getExpenseCategories() { return this.getData('expenseCategories'); },
    async saveExpenseCategories(data) { return this.saveData('expenseCategories', data); },

    // -- Dữ liệu trang Cài đặt & Khách hàng --
    async getCustomers() { return this.getData('customers'); },
    async saveCustomers(data) { return this.saveData('customers', data); },

    async getMembershipTiers() { return this.getData('membershipTiers'); },
    async saveMembershipTiers(data) { return this.saveData('membershipTiers', data); },

    async getPriceLists() { return this.getData('priceLists'); },
    async savePriceLists(data) { return this.saveData('priceLists', data); },
    
    async getHolidays() { return this.getData('holidays'); },
    async saveHolidays(data) { return this.saveData('holidays', data); },

    async getPermissions() { return this.getData('userPermissions'); },
    async savePermissions(data) { return this.saveData('userPermissions', data); },
    
    // START: SỬA LỖI - Thêm các hàm bị thiếu
    async getPaymentSettings() { return this.getData('paymentSettings'); },
    async savePaymentSettings(data) { return this.saveData('paymentSettings', data); },
    // END: SỬA LỖI

    async getGeneralFormSettings() { return this.getData('generalForm'); },
    async saveGeneralFormSettings(data) { return this.saveData('generalForm', data); },

    async getInvoiceFormSettings() { return this.getData('invoiceForm'); },
    async saveInvoiceFormSettings(data) { return this.saveData('invoiceForm', data); },
    
    async getStaffAccounts() { return this.getAccounts(); },
    async createStaffAccount(accountData) { return this.createAccount(accountData); },
    async updateStaffAccount(accountId, accountData) { return this.updateAccount(accountId, accountData); },
    async deleteStaffAccount(accountId) { return this.deleteAccount(accountId); },

    async getStaffData() { return this.getData('staffData'); },
    async saveStaffData(data) { return this.saveData('staffData', data); },
    async getSchedules() { return this.getData('schedules'); },
    async saveSchedules(data) { return this.saveData('schedules', data); },

    async getRegisteredShifts() { return this.getData('registeredShifts'); },
    async saveRegisteredShifts(data) { return this.saveData('registeredShifts', data); },

    // -- Dữ liệu trang Cài đặt (bổ sung) --
    async getShiftSettings() { return this.getData('shiftSettings'); },
    async saveShiftSettings(data) { return this.saveData('shiftSettings', data); },

    async getHelpContent() { return this.getData('helpContent'); },
    async saveHelpContent(data) { return this.saveData('helpContent', data); },
};