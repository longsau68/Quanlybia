// Bọc toàn bộ logic trong một hàm async để có thể dùng await
document.addEventListener('DOMContentLoaded', async () => {
    // === KIỂM TRA QUYỀN TRUY CẬP TRANG ===
    async function checkPagePermission() {
        const PAGE_FEATURE_ID = 'quanly_khachhang';
        const userRole = sessionStorage.getItem('userRole');
        
        if (userRole === 'user') {
            // ---- THAY ĐỔI: Chờ lấy dữ liệu permissions ----
            const permissions = await DataService.getPermissions();
            const hasPermission = permissions[PAGE_FEATURE_ID] && permissions[PAGE_FEATURE_ID].access === true;

            if (!hasPermission) {
                document.body.style.display = 'none';
                alert('Bạn không có quyền truy cập chức năng này.');
                window.location.href = 'index.html';
            }
        }
    }
    // Chờ kiểm tra quyền xong
    await checkPagePermission();

    const messageBox = document.getElementById('message-box');
    function showMessage(msg, type = 'success') {
        messageBox.textContent = msg;
        messageBox.style.backgroundColor = type === 'error' ? '#f44336' : '#4caf50';
        messageBox.style.display = 'block';
        setTimeout(() => {
            messageBox.style.display = 'none';
        }, 3000);
    }

    // === PHÂN QUYỀN GIAO DIỆN VÀ CHỨC NĂNG ===
    const userRole = sessionStorage.getItem('userRole');
    // ---- THAY ĐỔI: Chờ lấy dữ liệu permissions ----
    const permissions = await DataService.getPermissions();
    const customerPermissions = permissions.quanly_khachhang || {};

    const canAdd = userRole === 'admin' || customerPermissions.can_add === true;
    const canEdit = userRole === 'admin' || customerPermissions.can_edit === true;
    const canDelete = userRole === 'admin' || customerPermissions.can_delete === true;
    
    const addBtn = document.getElementById('addCustomerBtn');
    if (addBtn && !canAdd) {
        addBtn.style.display = 'none';
    }
    
    // --- LOGIC RIÊNG CỦA TRANG ---
    // ---- THAY ĐỔI: Chờ lấy dữ liệu khách hàng ----
    let customers = await DataService.getCustomers() || [];

    const customerModal = document.getElementById('customerModal');
    const historyModal = document.getElementById('historyModal');
    const customerForm = document.getElementById('customerForm');
    
    const searchInput = document.getElementById('searchInput');
    const sortSelect = document.getElementById('sortSelect');
    const paginationContainer = document.getElementById('pagination-container');
    
    let currentPage = 1;
    const ITEMS_PER_PAGE = 10;

    // ---- THAY ĐỔI: Chuyển thành hàm async để lưu dữ liệu ----
    async function saveData() {
        await DataService.saveCustomers(customers);
    }

    function formatCurrency(amount) {
        return new Intl.NumberFormat('vi-VN').format(amount || 0) + 'đ';
    }

    // ---- THAY ĐỔI: Chuyển thành hàm async vì nó gọi renderTable (cũng là async) ----
    async function renderMainView() {
        let filteredCustomers = [...customers];
        const searchTerm = searchInput.value.toLowerCase();
        if (searchTerm) {
            filteredCustomers = filteredCustomers.filter(c => 
                c.name.toLowerCase().includes(searchTerm) || 
                c.phone.includes(searchTerm)
            );
        }

        const sortMethod = sortSelect.value;
        switch(sortMethod) {
            case 'name-asc': filteredCustomers.sort((a, b) => a.name.localeCompare(b.name)); break;
            case 'name-desc': filteredCustomers.sort((a, b) => b.name.localeCompare(a.name)); break;
            case 'spent-desc': filteredCustomers.sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0)); break;
            case 'spent-asc': filteredCustomers.sort((a, b) => (a.totalSpent || 0) - (b.totalSpent || 0)); break;
            case 'visits-desc': filteredCustomers.sort((a, b) => (b.visitCount || 0) - (a.visitCount || 0)); break;
            case 'visits-asc': filteredCustomers.sort((a, b) => (a.visitCount || 0) - (b.visitCount || 0)); break;
        }

        const totalItems = filteredCustomers.length;
        const totalPages = Math.ceil(totalItems / ITEMS_PER_PAGE);
        if (currentPage > totalPages && totalPages > 0) currentPage = totalPages;
        const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
        const endIndex = startIndex + ITEMS_PER_PAGE;
        const paginatedCustomers = filteredCustomers.slice(startIndex, endIndex);
        
        await renderTable(paginatedCustomers);
        renderPagination(totalPages);
    }

    // ---- THAY ĐỔI: Chuyển thành hàm async vì nó cần lấy dữ liệu Hạng thẻ ----
    async function renderTable(customersToRender) {
        const defaultTier = { id: 'default', name: 'Thường' };
        // ---- THAY ĐỔI: Chờ lấy dữ liệu Hạng thẻ ----
        const storedTiers = await DataService.getMembershipTiers(); 
        const allTiers = [defaultTier, ...storedTiers];
        const tierMap = allTiers.reduce((map, tier) => { map[tier.id] = tier.name; return map; }, {});

        const tableBody = document.getElementById('customerTableBody');
        tableBody.innerHTML = '';
        if (customersToRender.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Không tìm thấy khách hàng nào.</td></tr>';
            return;
        }
        customersToRender.forEach(customer => {
            let actionsHTML = '';
            actionsHTML += `<button onclick="showTransactionHistory('${customer.id}')" title="Lịch sử giao dịch"><i class="fa-solid fa-receipt"></i></button>`;
            if (canEdit) actionsHTML += `<button onclick="editCustomer('${customer.id}')" title="Sửa"><i class="fa-solid fa-pen-to-square"></i></button>`;
            if (canDelete) actionsHTML += `<button class="delete-btn" onclick="deleteCustomer('${customer.id}')" title="Xóa"><i class="fa-solid fa-trash"></i></button>`;
            const tierName = tierMap[customer.membershipTierId] || 'Chưa có hạng';
            const row = `
                <tr>
                    <td>${customer.id}</td>
                    <td>${customer.name}</td>
                    <td>${customer.phone}</td>
                    <td>${tierName}</td>
                    <td>${formatCurrency(customer.totalSpent)}</td>
                    <td>${customer.visitCount || 0}</td>
                    <td class="actions">${actionsHTML}</td>
                </tr>`;
            tableBody.insertAdjacentHTML('beforeend', row);
        });
    }
    
    function renderPagination(totalPages) {
        paginationContainer.innerHTML = '';
        if (totalPages <= 1) return;

        const prevButton = document.createElement('button');
        prevButton.innerHTML = '&laquo; Trước';
        prevButton.className = 'pagination-btn';
        prevButton.disabled = currentPage === 1;
        prevButton.onclick = () => { currentPage--; renderMainView(); };
        paginationContainer.appendChild(prevButton);

        for (let i = 1; i <= totalPages; i++) {
            const pageButton = document.createElement('button');
            pageButton.textContent = i;
            pageButton.className = 'pagination-btn';
            if (i === currentPage) pageButton.classList.add('active');
            pageButton.onclick = () => { currentPage = i; renderMainView(); };
            paginationContainer.appendChild(pageButton);
        }

        const nextButton = document.createElement('button');
        nextButton.innerHTML = 'Sau &raquo;';
        nextButton.className = 'pagination-btn';
        nextButton.disabled = currentPage === totalPages;
        nextButton.onclick = () => { currentPage++; renderMainView(); };
        paginationContainer.appendChild(nextButton);
    }
    
    // ---- THAY ĐỔI: Chuyển thành hàm async vì nó cần lấy dữ liệu Hạng thẻ ----
    window.editCustomer = async (id) => {
        if (!canEdit) { showMessage('Bạn không có quyền sửa thông tin khách hàng.', 'error'); return; }
        const defaultTier = { id: 'default', name: 'Thường' };
        // ---- THAY ĐỔI: Chờ lấy dữ liệu Hạng thẻ ----
        const storedTiers = await DataService.getMembershipTiers();
        const allTiers = [defaultTier, ...storedTiers];
        const tierMap = allTiers.reduce((map, tier) => { map[tier.id] = tier.name; return map; }, {});
        const customer = customers.find(c => c.id === id);
        if (!customer) return;
        document.getElementById('modalTitle').innerText = 'Cập nhật Khách Hàng';
        document.getElementById('customerId').value = customer.id;
        document.getElementById('customerName').value = customer.name;
        document.getElementById('customerPhone').value = customer.phone;
        const tierName = tierMap[customer.membershipTierId] || 'Chưa có hạng';
        document.getElementById('membershipLevelDisplay').value = tierName;
        document.getElementById('notes').value = customer.notes || '';
        customerModal.style.display = 'flex';
    };

    // ---- THAY ĐỔI: Chuyển thành hàm async để chờ lưu dữ liệu ----
    window.deleteCustomer = async (id) => {
        if (!canDelete) { showMessage('Bạn không có quyền xóa khách hàng.', 'error'); return; }
        if (confirm('Bạn có chắc chắn muốn xóa khách hàng này?')) {
            customers = customers.filter(c => c.id !== id);
            await saveData();
            await renderMainView();
            showMessage('Đã xóa khách hàng thành công.');
        }
    };
    
    // ---- THAY ĐỔI: Chuyển thành hàm async vì nó cần lấy dữ liệu Hóa đơn ----
    window.showTransactionHistory = async (customerId) => {
        const customer = customers.find(c => c.id === customerId);
        if (!customer) { showMessage('Không tìm thấy khách hàng!', 'error'); return; }
        // ---- THAY ĐỔI: Chờ lấy dữ liệu Hóa đơn ----
        const allBills = await DataService.getSavedBills();
        const customerBills = allBills.filter(bill => bill.customerId === customerId).sort((a, b) => b.endTime - a.endTime);
        document.getElementById('historyCustomerName').textContent = `Khách hàng: ${customer.name}`;
        const historyTableBody = document.getElementById('historyTableBody');
        historyTableBody.innerHTML = '';
        if (customerBills.length === 0) {
            historyTableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">Khách hàng này chưa có giao dịch nào.</td></tr>';
        } else {
            customerBills.forEach(bill => {
                const row = `
                    <tr>
                        <td><a href="../chitiet/chitiet_hoadon.html?id=${bill.id}" target="_blank">${bill.id}</a></td>
                        <td>${new Date(bill.endTime).toLocaleString('vi-VN')}</td>
                        <td>${formatCurrency(bill.totalAmount)}</td>
                    </tr>`;
                historyTableBody.insertAdjacentHTML('beforeend', row);
            });
        }
        historyModal.style.display = 'flex';
    };

    addBtn.onclick = () => {
        if (!canAdd) { showMessage('Bạn không có quyền thêm khách hàng.', 'error'); return; }
        document.getElementById('modalTitle').innerText = 'Thêm Khách Hàng Mới';
        customerForm.reset();
        document.getElementById('customerId').value = '';
        document.getElementById('membershipLevelDisplay').value = 'Thường';
        customerModal.style.display = 'flex';
    };

    document.querySelectorAll('.close-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            customerModal.style.display = 'none';
            historyModal.style.display = 'none';
        });
    });
    
    window.onclick = (event) => {
        if (event.target == customerModal) customerModal.style.display = 'none';
        if (event.target == historyModal) historyModal.style.display = 'none';
    };

    // ---- THAY ĐỔI: Chuyển callback của event listener thành async ----
    customerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('customerId').value;
        if (id && !canEdit) { showMessage('Bạn không có quyền sửa thông tin khách hàng.', 'error'); return; }
        if (!id && !canAdd) { showMessage('Bạn không có quyền thêm khách hàng.', 'error'); return; }
        const name = document.getElementById('customerName').value;
        const phone = document.getElementById('customerPhone').value;
        const existingCustomer = customers.find(c => c.phone === phone && c.id !== id);
        if (existingCustomer) { showMessage('Số điện thoại này đã tồn tại trong hệ thống.', 'error'); return; }
        if (id) {
            const customer = customers.find(c => c.id === id);
            customer.name = name;
            customer.phone = phone;
            customer.notes = document.getElementById('notes').value;
        } else {
            const newCustomer = {
                id: `KH-${Date.now()}`, name, phone,
                membershipTierId: 'default', notes: document.getElementById('notes').value,
                totalSpent: 0, visitCount: 0
            };
            customers.push(newCustomer);
        }
        await saveData();
        await renderMainView();
        customerModal.style.display = 'none';
        showMessage(id ? 'Cập nhật khách hàng thành công!' : 'Thêm khách hàng mới thành công!');
    });
    
    // ---- THAY ĐỔI: Chuyển callback thành async để chờ renderMainView ----
    searchInput.addEventListener('input', async () => { currentPage = 1; await renderMainView(); });
    sortSelect.addEventListener('change', async () => { currentPage = 1; await renderMainView(); });

    // ---- THAY ĐỔI: Chờ render lần đầu ----
    await renderMainView();
});