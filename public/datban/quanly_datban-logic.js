// Bọc toàn bộ logic trong một hàm async để có thể dùng await
document.addEventListener('DOMContentLoaded', async () => { 
    // === KIỂM TRA QUYỀN TRUY CẬP TRANG ===
    // Hàm này phải được gọi bên trong async wrapper để có thể await
    async function checkPagePermission() {
        const PAGE_FEATURE_ID = 'quanly_datban';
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
    // Gọi hàm kiểm tra quyền ngay lập tức
    await checkPagePermission();

    const messageBox = document.getElementById('message-box');
    const showMessage = (msg, type = 'success') => {
        messageBox.textContent = msg;
        messageBox.style.backgroundColor = type === 'error' ? '#f44336' : (type === 'warning' ? '#fb8c00' : '#4caf50');
        messageBox.style.display = 'block';
        setTimeout(() => { messageBox.style.display = 'none'; }, 3000);
    };

    // === PHÂN QUYỀN GIAO DIỆN VÀ CHỨC NĂNG ===
    const userRole = sessionStorage.getItem('userRole');
    // ---- THAY ĐỔI: Chờ lấy dữ liệu permissions ----
    const permissions = await DataService.getPermissions();
    const bookingPermissions = permissions.quanly_datban || {};

    const canAdd = userRole === 'admin' || bookingPermissions.can_add === true;
    const canEdit = userRole === 'admin' || bookingPermissions.can_edit === true;
    const canCancel = userRole === 'admin' || bookingPermissions.can_cancel === true;
    
    const addBtn = document.getElementById('addBookingBtn');
    if (addBtn && !canAdd) {
        addBtn.style.display = 'none';
    }

    // --- LOGIC RIÊNG CỦA TRANG ---
    // ---- THAY ĐỔI: Chờ tải tất cả dữ liệu cần thiết từ DataService ----
    let bookings = await DataService.getBookings() || [];
    let tables = await DataService.getTables() || {};
    let customers = await DataService.getCustomers() || [];

    const modal = document.getElementById('bookingModal');
    const closeButtons = document.querySelectorAll('.close-btn');
    const bookingForm = document.getElementById('bookingForm');
    const startDateFilter = document.getElementById('startDateFilter');
    const endDateFilter = document.getElementById('endDateFilter');
    const searchInput = document.getElementById('searchInput');

    let currentPage = 1;
    const itemsPerPage = 10;

    // ---- THAY ĐỔI: Chuyển thành hàm async để lưu dữ liệu ----
    async function saveData() {
        await DataService.saveBookings(bookings);
    }
    
    function renderPaginationControls(totalItems) {
        const paginationContainer = document.getElementById('pagination-container');
        paginationContainer.innerHTML = '';
        const totalPages = Math.ceil(totalItems / itemsPerPage);

        if (totalPages <= 1) return;

        for (let i = 1; i <= totalPages; i++) {
            const button = document.createElement('button');
            button.textContent = i;
            button.className = `btn btn-sm ${i === currentPage ? 'btn-primary' : 'btn-secondary'}`;
            button.onclick = () => {
                currentPage = i;
                renderTable();
            };
            paginationContainer.appendChild(button);
        }
    }

    function renderTable() {
        const tableBody = document.getElementById('bookingTableBody');
        tableBody.innerHTML = '';
        
        const startDateValue = startDateFilter.value;
        const endDateValue = endDateFilter.value;
        const searchQuery = searchInput.value.toLowerCase();

        let filteredBookings = bookings.filter(b => {
            const bookingDateTime = new Date(b.bookingTime);
            const startDate = startDateValue ? new Date(startDateValue) : null;
            if(startDate) startDate.setHours(0, 0, 0, 0);
            const endDate = endDateValue ? new Date(endDateValue) : null;
            if(endDate) endDate.setHours(23, 59, 59, 999);

            const matchesDate = (!startDate || bookingDateTime >= startDate) && (!endDate || bookingDateTime <= endDate);
            const matchesSearch = !searchQuery || 
                                  b.customerName.toLowerCase().includes(searchQuery) ||
                                  b.customerPhone.includes(searchQuery);
            return matchesDate && matchesSearch;
        })
        .sort((a, b) => new Date(a.bookingTime) - new Date(b.bookingTime));

        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        const paginatedBookings = filteredBookings.slice(startIndex, endIndex);

        if (paginatedBookings.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Không có lịch đặt nào phù hợp.</td></tr>';
            renderPaginationControls(0);
            return;
        }

        paginatedBookings.forEach(booking => {
            const bookingDate = new Date(booking.bookingTime);
            const now = new Date();
            const isOverdue = booking.status === 'Confirmed' && bookingDate < now;
            
            const tableInfo = tables[booking.tableId] ? tables[booking.tableId].name : 'Bàn không xác định';
            const statusClass = `status-${booking.status.toLowerCase()}`;
            const statusText = {
                Confirmed: 'Đã xác nhận', Completed: 'Đã hoàn thành',
                Cancelled: 'Đã hủy', NoShow: 'Không đến'
            }[booking.status] || booking.status;

            let actions = '';
            if (booking.status === 'Confirmed') {
                actions = `<button class="btn btn-sm btn-success" onclick="checkInBooking('${booking.id}')" ${isOverdue ? 'disabled' : ''}><i class="fa-solid fa-right-to-bracket"></i> Check-in</button>`;
                if (canEdit) {
                     actions += ` <button class="btn btn-sm btn-secondary" onclick="editBooking('${booking.id}')"><i class="fa-solid fa-pen"></i> Sửa</button>`;
                }
                if (canCancel) {
                    actions += ` <button class="btn btn-sm btn-warning" onclick="markAsNoShow('${booking.id}')"><i class="fa-solid fa-user-clock"></i> Không đến</button>`;
                    actions += ` <button class="btn btn-sm btn-danger" onclick="cancelBooking('${booking.id}')"><i class="fa-solid fa-times"></i> Hủy</button>`;
                }
            }

            const row = `
                <tr>
                    <td>${bookingDate.toLocaleString('vi-VN')}</td>
                    <td>${tableInfo}</td>
                    <td>${booking.customerName} (${booking.customerPhone})</td>
                    <td>
                        <span class="status-badge ${statusClass}">${statusText}</span>
                        ${isOverdue ? '<span class="overdue-text">(Quá hạn)</span>' : ''}
                    </td>
                    <td class="actions-cell">${actions || '--'}</td>
                </tr>
            `;
            tableBody.insertAdjacentHTML('beforeend', row);
        });
        
        renderPaginationControls(filteredBookings.length);
    }

    window.checkInBooking = (id) => {
        const booking = bookings.find(b => b.id === id);
        if (!booking) return;
        const params = new URLSearchParams({ action: 'checkin', bookingId: id });
        window.location.href = `../ban/quanly_ban.html?${params.toString()}`;
    };
    
    window.editBooking = (id) => {
        if (!canEdit) {
            showMessage('Bạn không có quyền sửa lịch đặt.', 'error');
            return;
        }
        const booking = bookings.find(b => b.id === id);
        if (!booking) return;

        document.getElementById('modalTitle').textContent = 'Chỉnh sửa Lịch Đặt';
        populateSelectOptions(booking.tableId);
        document.getElementById('bookingId').value = booking.id;
        document.getElementById('bookingDateTime').value = booking.bookingTime;
        document.getElementById('tableId').value = booking.tableId;
        document.getElementById('customerId').value = booking.customerId;
        document.getElementById('customerName').value = booking.customerName;
        document.getElementById('customerPhone').value = booking.customerPhone;
        document.getElementById('notes').value = booking.notes;
        modal.style.display = 'flex';
    };

    // ---- THAY ĐỔI: Chuyển thành hàm async để cập nhật trạng thái bàn ----
    const updateTableStatus = async (tableId, newStatus) => {
        let currentTables = await DataService.getTables();
        if (currentTables[tableId]) {
            currentTables[tableId].status = newStatus;
            await DataService.saveTables(currentTables);
        }
    };

    // ---- THAY ĐỔI: Chuyển thành hàm async để chờ các tác vụ lưu ----
    window.cancelBooking = async (id) => {
        if (!canCancel) {
            showMessage('Bạn không có quyền hủy lịch đặt bàn.', 'error');
            return;
        }
        if (confirm('Bạn có muốn hủy lịch đặt này?')) {
            const booking = bookings.find(b => b.id === id);
            if (booking) {
                booking.status = 'Cancelled';
                await updateTableStatus(booking.tableId, 'Trống');
                await saveData();
                renderTable();
                showMessage('Đã hủy lịch đặt thành công.', 'success');
            }
        }
    };

    // ---- THAY ĐỔI: Chuyển thành hàm async để chờ các tác vụ lưu ----
    window.markAsNoShow = async (id) => {
        if (!canCancel) {
            showMessage('Bạn không có quyền thực hiện thao tác này.', 'error');
            return;
        }
         if (confirm('Đánh dấu lịch đặt này là "Không đến"?')) {
            const booking = bookings.find(b => b.id === id);
            if (booking) {
                booking.status = 'NoShow';
                await updateTableStatus(booking.tableId, 'Trống');
                await saveData();
                renderTable();
                showMessage('Đã đánh dấu lịch đặt là "Không đến".', 'warning');
            }
        }
    };

    function populateSelectOptions(currentTableId = null) {
        const tableSelect = document.getElementById('tableId');
        tableSelect.innerHTML = '<option value="">-- Chọn bàn --</option>';
        for(const id in tables) {
            if (tables[id].status === 'Trống' || id === currentTableId) {
                tableSelect.innerHTML += `<option value="${id}">${tables[id].name}</option>`;
            }
        }
        const customerSelect = document.getElementById('customerId');
        customerSelect.innerHTML = '<option value="">-- Khách vãng lai --</option>';
        customers.forEach(c => {
            customerSelect.innerHTML += `<option value="${c.id}">${c.name} - ${c.phone}</option>`;
        });
    }

    document.getElementById('customerId').addEventListener('change', (e) => {
        const selectedId = e.target.value;
        const customer = customers.find(c => c.id === selectedId);
        const saveCustomerContainer = document.getElementById('saveNewCustomerContainer');
        if(customer) {
            document.getElementById('customerName').value = customer.name;
            document.getElementById('customerPhone').value = customer.phone;
            saveCustomerContainer.style.display = 'none';
            document.getElementById('saveNewCustomer').checked = false;
        } else {
            document.getElementById('customerName').value = '';
            document.getElementById('customerPhone').value = '';
            saveCustomerContainer.style.display = 'block';
        }
    });
    
    addBtn.onclick = () => {
        if (!canAdd) {
            showMessage('Bạn không có quyền tạo lịch đặt bàn.', 'error');
            return;
        }
        document.getElementById('modalTitle').textContent = 'Tạo Lịch Đặt Bàn';
        populateSelectOptions();
        bookingForm.reset();
        document.getElementById('bookingId').value = '';
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        document.getElementById('bookingDateTime').min = now.toISOString().slice(0, 16);
        document.getElementById('saveNewCustomerContainer').style.display = 'block';
        modal.style.display = 'flex';
    };

    closeButtons.forEach(btn => {
        btn.onclick = () => modal.style.display = 'none';
    });

    window.onclick = (event) => {
        if (event.target == modal) modal.style.display = 'none';
    };
    
    function handleFilterChange() {
        currentPage = 1;
        renderTable();
    }

    startDateFilter.addEventListener('change', handleFilterChange);
    endDateFilter.addEventListener('change', handleFilterChange);
    searchInput.addEventListener('input', handleFilterChange);

    function checkForConflict(tableId, dateTime, bookingIdToIgnore = null) {
        const newBookingTime = new Date(dateTime).getTime();
        const conflictWindow = 2 * 60 * 60 * 1000;
        for (const booking of bookings) {
            if (booking.id === bookingIdToIgnore || booking.tableId !== tableId || booking.status === 'Cancelled' || booking.status === 'NoShow') continue;
            const existingBookingTime = new Date(booking.bookingTime).getTime();
            if (Math.abs(newBookingTime - existingBookingTime) < conflictWindow) {
                return `Bàn này đã có lịch đặt khác vào lúc ${new Date(existingBookingTime).toLocaleString('vi-VN')}. Vui lòng kiểm tra lại.`;
            }
        }
        return null;
    }
    
    // ---- THAY ĐỔI: Chuyển callback của event listener thành async ----
    bookingForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const bookingId = document.getElementById('bookingId').value;
        if (bookingId && !canEdit) {
            showMessage('Bạn không có quyền sửa lịch đặt.', 'error');
            return;
        }
        if (!bookingId && !canAdd) {
            showMessage('Bạn không có quyền tạo lịch đặt.', 'error');
            return;
        }

        const selectedTableId = document.getElementById('tableId').value;
        const bookingDateTimeValue = document.getElementById('bookingDateTime').value;
        
        const conflictMessage = checkForConflict(selectedTableId, bookingDateTimeValue, bookingId);
        if (conflictMessage) {
            showMessage(conflictMessage, 'error');
            return;
        }
        
        const customerName = document.getElementById('customerName').value;
        const customerPhone = document.getElementById('customerPhone').value;

        if (bookingId) {
            const booking = bookings.find(b => b.id === bookingId);
            if (booking) {
                const oldTableId = booking.tableId;
                if(oldTableId !== selectedTableId) await updateTableStatus(oldTableId, 'Trống');
                booking.bookingTime = bookingDateTimeValue;
                booking.tableId = selectedTableId;
                booking.customerId = document.getElementById('customerId').value;
                booking.customerName = customerName;
                booking.customerPhone = customerPhone;
                booking.notes = document.getElementById('notes').value;
            }
        } else {
             const newBooking = {
                id: `BK-${Date.now()}`, bookingTime: bookingDateTimeValue, tableId: selectedTableId,
                customerId: document.getElementById('customerId').value, customerName: customerName,
                customerPhone: customerPhone, notes: document.getElementById('notes').value, status: 'Confirmed'
            };
            bookings.push(newBooking);

            if (document.getElementById('saveNewCustomer').checked) {
                const isExisting = customers.some(c => c.phone === customerPhone);
                if (!isExisting) {
                    // ---- THAY ĐỔI: Chờ lấy và lưu khách hàng mới ----
                    let currentCustomers = await DataService.getCustomers();
                    const newCustomer = {
                        id: `KH-${Date.now()}`, name: customerName, phone: customerPhone,
                        membershipTierId: 'default', notes: '', totalSpent: 0, visitCount: 0
                    };
                    currentCustomers.push(newCustomer);
                    await DataService.saveCustomers(currentCustomers);
                    customers = currentCustomers; 
                }
            }
        }
        
        await saveData(); 
        await updateTableStatus(selectedTableId, 'Đã đặt');
        
        startDateFilter.value = bookingDateTimeValue.split('T')[0];
        endDateFilter.value = bookingDateTimeValue.split('T')[0];
        updateActiveButton(null);
        handleFilterChange();
        modal.style.display = 'none';

        showMessage(bookingId ? 'Cập nhật lịch đặt thành công!' : 'Tạo lịch đặt mới thành công!', 'success');
    });

    const presetButtons = document.querySelectorAll('#date-presets button');
    function updateActiveButton(activeButton) {
        presetButtons.forEach(btn => {
            btn.classList.remove('btn-primary');
            btn.classList.add('btn-secondary');
        });
        if(activeButton) {
            activeButton.classList.add('btn-primary');
            activeButton.classList.remove('btn-secondary');
        }
    }
    
    function formatDate(date) {
        return date.toISOString().split('T')[0];
    }

    document.getElementById('todayBtn').addEventListener('click', (e) => {
        const today = new Date();
        startDateFilter.value = formatDate(today);
        endDateFilter.value = formatDate(today);
        updateActiveButton(e.target);
        handleFilterChange();
    });

    document.getElementById('yesterdayBtn').addEventListener('click', (e) => {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        startDateFilter.value = formatDate(yesterday);
        endDateFilter.value = formatDate(yesterday);
        updateActiveButton(e.target);
        handleFilterChange();
    });

    document.getElementById('last7DaysBtn').addEventListener('click', (e) => {
        const today = new Date();
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
        startDateFilter.value = formatDate(sevenDaysAgo);
        endDateFilter.value = formatDate(today);
        updateActiveButton(e.target);
        handleFilterChange();
    });

    document.getElementById('thisMonthBtn').addEventListener('click', (e) => {
        const now = new Date();
        const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
        const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        startDateFilter.value = formatDate(firstDay);
        endDateFilter.value = formatDate(lastDay);
        updateActiveButton(e.target);
        handleFilterChange();
    });
    
    startDateFilter.addEventListener('input', () => updateActiveButton(null));
    endDateFilter.addEventListener('input', () => updateActiveButton(null));

    // Khởi tạo hiển thị bảng
    document.getElementById('todayBtn').click();
});