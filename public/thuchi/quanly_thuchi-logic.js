document.addEventListener('DOMContentLoaded', async () => {
    // --- KHAI BÁO BIẾN TRẠNG THÁI VÀ CẤU HÌNH ---
    let allTransactions = []; // Biến lưu trữ toàn bộ giao dịch, chỉ tải 1 lần
    let currentTransactionId = null;
    let currentPage = 1;
    const transactionsPerPage = 10;
    const PAGE_FEATURE_ID = 'quanly_thuchi';
    const userRole = sessionStorage.getItem('userRole');
    let permissions = {};

    // --- KHAI BÁO CÁC BIẾN DOM ---
    const modal = document.getElementById('addTransactionModal');
    const closeButton = document.querySelector('.close-button');
    const transactionForm = document.getElementById('transactionForm');
    const transactionIdInput = document.getElementById('transactionId');
    const transactionTypeInput = document.getElementById('transactionType');
    const transactionSourceSelect = document.getElementById('transactionSource');
    const transactionAmountInput = document.getElementById('transactionAmount');
    const transactionDescriptionInput = document.getElementById('transactionDescription');
    const transactionCategoryGroup = document.getElementById('expense-category-group');
    const transactionCategorySelect = document.getElementById('transactionCategory');
    const formTitle = modal.querySelector('h2');
    const searchInput = document.getElementById('searchInput');
    const transactionTableBodyEl = document.getElementById('transaction-table-body');
    const beginningBalanceEl = document.getElementById('beginning-balance');
    const totalIncomeEl = document.getElementById('total-income');
    const totalExpenseEl = document.getElementById('total-expense');
    const paginationControlsEl = document.getElementById('pagination-controls');
    const addIncomeBtn = document.querySelector('.btn-primary');
    const addExpenseBtn = document.querySelector('.btn-secondary');
    const exportBtn = document.querySelector('.btn-export');
    const typeFilterInputs = document.querySelectorAll('input[name="type-filter"]');
    const startDateInput = document.getElementById('start-date');
    const endDateInput = document.getElementById('end-date');
    const quickFilterBtns = document.querySelectorAll('.quick-filter-btn');
    const messageBox = document.getElementById('message-box');

    // --- CÁC HÀM TIỆN ÍCH ---
    function showMessage(msg, type = 'success') {
        messageBox.textContent = msg;
        messageBox.style.backgroundColor = type === 'error' ? '#f44336' : '#4caf50';
        messageBox.classList.add('show');
        setTimeout(() => { messageBox.classList.remove('show'); }, 3000);
    }

    function formatCurrency(amount) {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
    }

    function parseVietnameseDate(dateString) {
        if (!dateString) return null;
        // Ưu tiên xử lý định dạng ISO 8601 mới (ví dụ: "2025-10-14T09:50:00.000Z")
        const isoDate = new Date(dateString);
        if (!isNaN(isoDate.getTime())) {
            return isoDate;
        }

        // Xử lý định dạng cũ "HH:mm:ss, dd/MM/yyyy" cho dữ liệu đã tồn tại
        if (typeof dateString === 'string') {
            const cleanedString = dateString.replace(',', '');
            const parts = cleanedString.split(' ');
            if (parts.length < 2) return null;
            const timeParts = parts[0].split(':');
            const dateParts = parts[1].split('/');
            if (timeParts.length < 2 || dateParts.length < 3) return null;
            const [day, month, year] = dateParts.map(p => parseInt(p, 10));
            const [hours, minutes, seconds] = timeParts.map(p => parseInt(p, 10));
            if ([day, month, year, hours, minutes].some(isNaN)) return null;
            // Lưu ý: Tháng trong new Date() bắt đầu từ 0
            return new Date(year, month - 1, day, hours, minutes, seconds || 0);
        }
        
        return null;
    }

    // --- CÁC HÀM RENDER GIAO DIỆN ---
    function renderPage(transactionsToRender) {
        const startIndex = (currentPage - 1) * transactionsPerPage;
        const paginatedTransactions = transactionsToRender.slice(startIndex, startIndex + transactionsPerPage);
        
        if (paginatedTransactions.length > 0) {
            const tableRowsHTML = paginatedTransactions.map(transaction => {
                const amountClass = transaction.type === 'income' ? 'income' : 'expense';
                let actionButtonsHTML = '';
                if (checkUserPermission('can_edit')) actionButtonsHTML += `<button class="btn-edit" data-id="${transaction.id}"><i class="fa-solid fa-pen-to-square"></i> Sửa</button>`;
                if (checkUserPermission('can_delete')) actionButtonsHTML += `<button class="btn-delete" data-id="${transaction.id}"><i class="fa-solid fa-trash-can"></i> Xóa</button>`;
                
                // Sử dụng new Date() để đảm bảo đọc được cả định dạng ISO và định dạng cũ
                const transactionDate = new Date(transaction.date);
                const displayDate = !isNaN(transactionDate) ? transactionDate.toLocaleString('vi-VN') : 'Ngày không hợp lệ';

                return `
                <tr>
                    <td data-label="Mã phiếu">${transaction.id}</td>
                    <td data-label="Thời gian">${displayDate}</td>
                    <td data-label="Nguồn quỹ">${transaction.source || 'N/A'}</td>
                    <td data-label="Mô tả" class="cell-description">${transaction.description}</td>
                    <td data-label="Loại chi phí">${transaction.type === 'expense' ? transaction.category || 'Chưa phân loại' : ''}</td>
                    <td data-label="Số tiền" class="cell-amount ${amountClass}">${formatCurrency(transaction.amount)}</td>
                    <td data-label="Hành động" class="action-buttons-cell">${actionButtonsHTML}</td>
                </tr>`;
        }).join('');
        transactionTableBodyEl.innerHTML = tableRowsHTML;
        } else {
            transactionTableBodyEl.innerHTML = '<tr><td colspan="7" style="text-align: center; color: #888;">Không có giao dịch nào.</td></tr>';
        }

        renderPaginationControls(transactionsToRender.length);
    }
    
    function renderPaginationControls(totalTransactions) {
        const totalPages = Math.ceil(totalTransactions / transactionsPerPage);
        paginationControlsEl.innerHTML = '';
        if (totalPages <= 1) return;

        const createButton = (text, page, disabled = false) => {
            const btn = document.createElement('button');
            btn.innerHTML = text;
            btn.disabled = disabled;
            if (page) {
                if (page === currentPage) btn.classList.add('active');
                btn.addEventListener('click', () => { currentPage = page; applyFilters(); });
            } else {
                 btn.addEventListener('click', () => { 
                    if(text.includes('Trước')) currentPage--; else currentPage++;
                    applyFilters();
                 });
            }
            return btn;
        };

        paginationControlsEl.appendChild(createButton('&laquo; Trước', null, currentPage === 1));
        for (let i = Math.max(1, currentPage - 2); i <= Math.min(totalPages, currentPage + 2); i++) {
            paginationControlsEl.appendChild(createButton(i, i));
        }
        paginationControlsEl.appendChild(createButton('Sau &raquo;', null, currentPage === totalPages));
    }

    function updateSummary(transactions) {
        let totalIncome = 0, totalExpense = 0;
        transactions.forEach(t => t.type === 'income' ? totalIncome += t.amount : totalExpense += t.amount);
        beginningBalanceEl.textContent = formatCurrency(0);
        totalIncomeEl.textContent = formatCurrency(totalIncome);
        totalExpenseEl.textContent = `-${formatCurrency(totalExpense)}`;
    }

    // --- XỬ LÝ DỮ LIỆU VÀ LOGIC ---
    function applyFilters() {
        const searchQuery = searchInput.value.toLowerCase().trim();
        const selectedTypes = Array.from(typeFilterInputs).filter(i => i.checked).map(i => i.value);
        const startDate = new Date(startDateInput.value); startDate.setHours(0, 0, 0, 0);
        const endDate = new Date(endDateInput.value); endDate.setHours(23, 59, 59, 999);

        let filteredTransactions = allTransactions.filter(t => {
            const txDate = parseVietnameseDate(t.date);
            if (!txDate) return false;
            return selectedTypes.includes(t.type) &&
                   (!searchQuery || t.id.toLowerCase().includes(searchQuery) || t.description.toLowerCase().includes(searchQuery)) &&
                   (txDate >= startDate && txDate <= endDate);
        });

        updateSummary(filteredTransactions);
        renderPage(filteredTransactions);
    }

    async function populateCategoryDropdown(selectedCategoryName = '') {
        const categories = await DataService.getExpenseCategories();
        transactionCategorySelect.innerHTML = '<option value="">-- Chọn loại chi phí --</option>';
        if (categories && categories.length > 0) {
            categories.forEach(cat => {
                const option = document.createElement('option');
                option.value = cat.name;
                option.textContent = cat.name;
                if (cat.name === selectedCategoryName) {
                    option.selected = true;
                }
                transactionCategorySelect.appendChild(option);
            });
        }
    }

    async function openModal(type, transactionToEdit = null) {
        formTitle.textContent = transactionToEdit ? 'Sửa Phiếu' : (type === 'income' ? 'Tạo Phiếu Thu' : 'Tạo Phiếu Chi');
        currentTransactionId = transactionToEdit ? transactionToEdit.id : null;
        transactionForm.reset();

        if (transactionToEdit) {
            transactionIdInput.value = transactionToEdit.id;
            transactionTypeInput.value = transactionToEdit.type;
            transactionSourceSelect.value = transactionToEdit.source || '';
            transactionAmountInput.value = transactionToEdit.amount;
            transactionDescriptionInput.value = transactionToEdit.description;
            await populateCategoryDropdown(transactionToEdit.category);
        } else {
            const prefix = type === 'income' ? 'PT-HD-' : 'PC-HD-';
            transactionIdInput.value = `${prefix}${Date.now()}`;
            transactionTypeInput.value = type;
            transactionSourceSelect.value = '';
            await populateCategoryDropdown();
        }

        transactionIdInput.readOnly = true;
        transactionCategoryGroup.style.display = transactionTypeInput.value === 'expense' ? 'block' : 'none';
        transactionCategorySelect.required = transactionTypeInput.value === 'expense';
        modal.style.display = "block";
    }

    // --- CÁC HÀM XỬ LÝ SỰ KIỆN ---
    function handleEditClick(id) {
        if (!checkUserPermission('can_edit')) { showMessage('Bạn không có quyền.', 'error'); return; }
        const transaction = allTransactions.find(t => t.id === id);
        if (transaction) openModal(transaction.type, transaction);
    }

    async function handleDeleteClick(id) {
        if (!checkUserPermission('can_delete')) { showMessage('Bạn không có quyền.', 'error'); return; }
        if (confirm('Bạn có chắc muốn xóa giao dịch này?')) {
            allTransactions = allTransactions.filter(t => t.id !== id);
            await DataService.saveTransactions(allTransactions);
            showMessage('Đã xóa giao dịch thành công.');
            applyFilters();
        }
    }

    // --- KHỞI TẠO VÀ GẮN SỰ KIỆN BAN ĐẦU ---
    function checkUserPermission(subFeatureId) {
        if (userRole === 'admin') return true;
        return permissions[PAGE_FEATURE_ID] && permissions[PAGE_FEATURE_ID][subFeatureId] === true;
    }

    function initializeEventListeners() {
        // Sự kiện cho các nút Lập phiếu
        if (checkUserPermission('can_add_income')) addIncomeBtn.addEventListener('click', () => openModal('income'));
        else addIncomeBtn.style.display = 'none';
        
        if (checkUserPermission('can_add_expense')) addExpenseBtn.addEventListener('click', () => openModal('expense'));
        else addExpenseBtn.style.display = 'none';

        // Sự kiện cho Modal
        closeButton.addEventListener('click', () => modal.style.display = "none");
        window.addEventListener('click', e => { if (e.target == modal) modal.style.display = "none"; });
        
        transactionTypeInput.addEventListener('change', () => {
            const isExpense = transactionTypeInput.value === 'expense';
            transactionCategoryGroup.style.display = isExpense ? 'block' : 'none';
            transactionCategorySelect.required = isExpense;
        });

        // Sự kiện cho Form
        transactionForm.addEventListener('submit', async function(event) {
            event.preventDefault();
            const isEditing = !!currentTransactionId;
            const canAdd = (transactionTypeInput.value === 'income' && checkUserPermission('can_add_income')) || (transactionTypeInput.value === 'expense' && checkUserPermission('can_add_expense'));
            
            if ((isEditing && !checkUserPermission('can_edit')) || (!isEditing && !canAdd)) {
                showMessage('Bạn không có quyền thực hiện hành động này.', 'error'); 
                return;
            }

            const newTransactionData = {
                id: transactionIdInput.value,
                type: transactionTypeInput.value,
                source: transactionSourceSelect.value,
                description: transactionDescriptionInput.value.trim(),
                amount: parseFloat(transactionAmountInput.value),
                category: transactionTypeInput.value === 'expense' ? transactionCategorySelect.value : null,
                date: new Date().toISOString()

            };
            
            if (!newTransactionData.description || !newTransactionData.source || isNaN(newTransactionData.amount) || newTransactionData.amount <= 0 || (newTransactionData.type === 'expense' && !newTransactionData.category)) {
                showMessage('Vui lòng nhập đầy đủ và hợp lệ.', 'error');
                return;
            }

            if (currentTransactionId) {
                const index = allTransactions.findIndex(t => t.id === currentTransactionId);
                if (index > -1) {
                    allTransactions[index] = { ...allTransactions[index], ...newTransactionData };
                    showMessage('Cập nhật phiếu thành công!');
                }
            } else {
                allTransactions.unshift(newTransactionData);
                showMessage('Tạo phiếu mới thành công!');
            }
            
            allTransactions.sort((a, b) => (parseVietnameseDate(b.date) || 0) - (parseVietnameseDate(a.date) || 0));
            await DataService.saveTransactions(allTransactions);
            
            modal.style.display = "none";
            applyFilters();
        });

        // Event Delegation cho các nút Sửa/Xóa trên bảng
        transactionTableBodyEl.addEventListener('click', (event) => {
            const button = event.target.closest('button');
            if (!button) return;

            const id = button.dataset.id;
            if (button.classList.contains('btn-edit')) {
                handleEditClick(id);
            } else if (button.classList.contains('btn-delete')) {
                handleDeleteClick(id);
            }
        });

        // Sự kiện cho các bộ lọc
        quickFilterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                quickFilterBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const range = btn.dataset.range;
                let startDate = new Date(), endDate = new Date();
                switch (range) {
                    case 'today': startDate = endDate; break;
                    case 'yesterday': startDate = endDate = new Date(new Date().setDate(endDate.getDate() - 1)); break;
                    case 'last7days': startDate = new Date(new Date().setDate(endDate.getDate() - 6)); break;
                    case 'thismonth': startDate = new Date(endDate.getFullYear(), endDate.getMonth(), 1); break;
                }
                startDateInput.valueAsDate = startDate;
                endDateInput.valueAsDate = endDate;
                applyFilters();
            });
        });

        const filterChangeHandler = () => { applyFilters(); };
        const dateChangeHandler = () => { quickFilterBtns.forEach(b => b.classList.remove('active')); filterChangeHandler(); };

        startDateInput.addEventListener('change', dateChangeHandler);
        endDateInput.addEventListener('change', dateChangeHandler);
        typeFilterInputs.forEach(input => input.addEventListener('change', () => { currentPage = 1; filterChangeHandler(); }));
        searchInput.addEventListener('input', () => { currentPage = 1; filterChangeHandler(); });

        // Sự kiện cho nút Xuất file
        exportBtn.addEventListener('click', () => {
            const searchQuery = searchInput.value.toLowerCase().trim();
            const selectedTypes = Array.from(typeFilterInputs).filter(i => i.checked).map(i => i.value);
            const startDate = new Date(startDateInput.value); startDate.setHours(0, 0, 0, 0);
            const endDate = new Date(endDateInput.value); endDate.setHours(23, 59, 59, 999);

            const dataToExport = allTransactions.filter(t => {
                const txDate = parseVietnameseDate(t.date);
                if (!txDate) return false;
                return selectedTypes.includes(t.type) &&
                       (!searchQuery || t.id.toLowerCase().includes(searchQuery) || t.description.toLowerCase().includes(searchQuery)) &&
                       (txDate >= startDate && txDate <= endDate);
            });
            
            if (dataToExport.length === 0) { 
                showMessage("Không có dữ liệu để xuất.", "error"); 
                return; 
            }
            
            const formattedData = dataToExport.map(t => ({
                "Mã Phiếu": t.id,
                "Thời Gian": t.date,
                "Nguồn Quỹ": t.source || 'N/A',
                "Loại Phiếu": t.type === 'income' ? 'Phiếu Thu' : 'Phiếu Chi',
                "Loại Chi Phí": t.category || '',
                "Mô Tả": t.description,
                "Số Tiền": t.amount
            }));
            
            const worksheet = XLSX.utils.json_to_sheet(formattedData);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Sổ Quỹ");
            XLSX.writeFile(workbook, `SoQuy_${new Date().toLocaleDateString('vi-VN').replace(/\//g, '-')}.xlsx`);
        });
    }

    async function initializeApp() {
        // Kiểm tra quyền truy cập trang
        if (userRole === 'user') {
            permissions = await DataService.getPermissions();
            const hasAccess = permissions[PAGE_FEATURE_ID] && permissions[PAGE_FEATURE_ID].access === true;
            if (!hasAccess) {
                document.body.style.display = 'none';
                alert('Bạn không có quyền truy cập chức năng này.');
                window.location.href = 'index.html';
                return;
            }
        }
        
        // Tải dữ liệu một lần duy nhất
        allTransactions = await DataService.getTransactions();
        allTransactions.sort((a, b) => (parseVietnameseDate(b.date) || 0) - (parseVietnameseDate(a.date) || 0));
        
        // Gắn các sự kiện cho bộ lọc và các nút
        initializeEventListeners();
        
        // Áp dụng bộ lọc mặc định để hiển thị dữ liệu lần đầu
        document.querySelector('.quick-filter-btn[data-range="thismonth"]').click();
    }

    // --- BẮT ĐẦU CHẠY ỨNG DỤNG ---
    initializeApp();
});