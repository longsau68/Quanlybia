function showMessage(msg, type = 'success') {
    const messageBox = document.getElementById('message-box');
    if (!messageBox) return;
    messageBox.textContent = msg;
    messageBox.className = 'message-box';
    messageBox.classList.add(type);
    messageBox.style.display = 'block';
    setTimeout(() => { messageBox.classList.add('show'); }, 10);
    setTimeout(() => {
        messageBox.classList.remove('show');
        setTimeout(() => {
             if (!messageBox.classList.contains('show')) { messageBox.style.display = 'none'; }
        }, 500);
    }, 3000);
}

document.addEventListener('DOMContentLoaded', async () => {
    // === KIỂM TRA QUYỀN TRUY CẬP TRANG ===
    await (async function checkPagePermission() {
        const PAGE_FEATURE_ID = 'quanly_nhanvien';
        const userRole = sessionStorage.getItem('userRole');
        if (userRole === 'user') {
            try {
                const permissions = await DataService.getPermissions() || {};
                const hasPermission = permissions[PAGE_FEATURE_ID] && permissions[PAGE_FEATURE_ID].access === true;
                if (!hasPermission) {
                    document.body.style.display = 'none';
                    showMessage('Bạn không có quyền truy cập chức năng này. Đang chuyển hướng...', 'error');
                    setTimeout(() => { window.location.href = '/index/index.html'; }, 1500);
                }
            } catch (error) {
                console.error("Lỗi khi kiểm tra quyền truy cập:", error);
                document.body.style.display = 'none';
                window.location.href = '/index/index.html';
            }
        }
    })();

    // === TẢI DỮ LIỆU BAN ĐẦU ===
    const userRole = sessionStorage.getItem('userRole');
    const permissions = await DataService.getPermissions() || {};
    const shiftSettings = await DataService.getShiftSettings() || { workDays: [], shifts: [] };
    let staffData = await DataService.getStaffData() || [];
    let schedules = await DataService.getSchedules() || {};
    let registeredShifts = await DataService.getRegisteredShifts() || {};

    // === LOGIC MỚI: XỬ LÝ HẠN CHÓT ĐĂNG KÝ VÀ NGÀY CHẤM CÔNG ===
    const registrationDeadline = shiftSettings.registrationDeadline ? new Date(shiftSettings.registrationDeadline) : null;
    const isRegistrationLocked = registrationDeadline && (new Date() > registrationDeadline);
    const todayKey = getDayKey(new Date());

    // === XỬ LÝ QUYỀN HẠN CHI TIẾT ===
    const nvPermissions = (permissions.quanly_nhanvien || {});
    const canAdd = userRole === 'admin' || nvPermissions.can_add === true;
    const canEdit = userRole === 'admin' || nvPermissions.can_edit === true;
    const canDelete = userRole === 'admin' || nvPermissions.can_delete === true;

    // Ẩn/hiện các tab dựa trên quyền
    if (userRole === 'user') {
        const tabButtonsMap = {
            'employee-management': document.querySelector('.tab-button[data-tab="employee-management"]'),
            'attendance': document.querySelector('.tab-button[data-tab="attendance"]'),
            'shift-registration': document.querySelector('.tab-button[data-tab="shift-registration"]')
        };
        if (!nvPermissions.view_tab_quanlynhanvien) {
            if(tabButtonsMap['employee-management']) tabButtonsMap['employee-management'].style.display = 'none';
        }
        if (!nvPermissions.view_tab_chamcong) {
            if(tabButtonsMap['attendance']) tabButtonsMap['attendance'].style.display = 'none';
        }
        if (!nvPermissions.view_tab_dangkyca) {
            if(tabButtonsMap['shift-registration']) tabButtonsMap['shift-registration'].style.display = 'none';
        }
        const availableTabs = Object.keys(tabButtonsMap).filter(tabKey => {
            const button = tabButtonsMap[tabKey];
            return button && button.style.display !== 'none';
        });
        if (availableTabs.length > 0) {
             document.querySelectorAll('.tab-button, .tab-content').forEach(el => el.classList.remove('active'));
             const defaultTabKey = availableTabs[0];
             const defaultTabButton = tabButtonsMap[defaultTabKey];
             const defaultTabContent = document.getElementById(defaultTabKey);
             if (defaultTabButton) defaultTabButton.classList.add('active');
             if (defaultTabContent) defaultTabContent.classList.add('active');
        } else {
             const tabContainer = document.querySelector('.tab-container');
             if(tabContainer) tabContainer.style.display = 'none';
        }
        const addEmployeeBtn = document.getElementById('addEmployeeBtn');
        if (addEmployeeBtn && !canAdd) {
            addEmployeeBtn.style.display = 'none';
        }
    }

    const workDaysInWeek = shiftSettings.workDays ? shiftSettings.workDays.map(d => parseInt(d, 10)) : [];
    let currentStartDate = startOfWeek(new Date());
    let currentRegWeekStartDate = startOfWeek(new Date());
    let searchedEmployeeId = null;
    let searchedRegEmployeeId = null;

    // === CÁC HÀM TIỆN ÍCH ===
    function startOfWeek(date) {
        const d = new Date(date);
        const day = d.getDay();
        const diff = d.getDate() - day + (day === 0 ? -6 : 1);
        return new Date(d.setDate(diff));
    }
    function getDayKey(date) { return date.toISOString().split('T')[0]; }
    function formatDate(date) {
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        return `${day}/${month}`;
    }
    function formatTime12h(timeString) {
        if (!timeString || typeof timeString !== 'string') return '';
        const [hours, minutes] = timeString.split(':');
        let h = parseInt(hours, 10);
        const ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12; h = h ? h : 12;
        return `${h}:${minutes} ${ampm}`;
    }
    function generateUniqueId() {
        let newId;
        do {
            newId = Math.floor(100000 + Math.random() * 900000);
        } while (staffData.some(employee => employee.id === newId));
        return newId;
    }
    function getAttendanceStatus(checkIn, shiftStartTime24) {
        if (!checkIn) return null;
        const [ciH, ciM] = checkIn.split(':').map(Number);
        const [sH, sM] = shiftStartTime24.split(':').map(Number);
        return (ciH * 60 + ciM) <= (sH * 60 + sM) ? 'present' : 'late';
    }
    function calculateTotalHours(checkIn, checkOut) {
        if (!checkIn || !checkOut) return null;
        const [ciH, ciM] = checkIn.split(':').map(Number);
        const [coH, coM] = checkOut.split(':').map(Number);
        let startMinutes = ciH * 60 + ciM;
        let endMinutes = coH * 60 + coM;
        if (endMinutes < startMinutes) { endMinutes += 24 * 60; }
        return ((endMinutes - startMinutes) / 60).toFixed(2);
    }
    const openModal = (modalId) => {
        document.getElementById('modalOverlay').style.display = 'block';
        document.getElementById(modalId).style.display = 'block';
    };
    const closeModal = (modalId) => {
        document.getElementById('modalOverlay').style.display = 'none';
        document.getElementById(modalId).style.display = 'none';
    };
    window.openModal = openModal; window.closeModal = closeModal;
    const showConfirmModal = (message, callback) => {
        document.getElementById('confirmModalText').textContent = message;
        document.getElementById('confirmActionBtn').onclick = () => {
            if (callback) callback();
            closeModal('confirmModal');
        };
        openModal('confirmModal');
    };

    // === LOGIC TAB QUẢN LÝ NHÂN VIÊN ===
    function renderEmployeeTable() {
        const tableBody = document.querySelector('#employeeTable tbody');
        const actionsHeader = document.querySelector('#employeeTable .actions-header');
        tableBody.innerHTML = '';
        if (!canEdit && !canDelete) {
            if(actionsHeader) actionsHeader.style.display = 'none';
        } else {
            if(actionsHeader) actionsHeader.style.display = '';
        }
        staffData.forEach(employee => {
            const row = document.createElement('tr');
            row.dataset.employeeId = employee.id;
            let actionsHTML = '';
            if (canEdit || canDelete) {
                actionsHTML += '<div class="action-buttons">';
                if (canEdit) actionsHTML += `<button class="edit-btn" data-id="${employee.id}"><i class="fa-solid fa-pen-to-square"></i></button>`;
                if (canDelete) actionsHTML += `<button class="delete-btn" data-id="${employee.id}"><i class="fa-solid fa-trash"></i></button>`;
                actionsHTML += '</div>';
            }
            row.innerHTML = `
                <td>${employee.id}</td>
                <td class="avatar-cell"><img src="${employee.avatar || '/images/icon.png'}" alt="${employee.name}"></td>
                <td>${employee.name}</td>
                <td>${employee.position}</td>
                <td>${employee.phone}</td>
                ${(canEdit || canDelete) ? `<td>${actionsHTML}</td>` : ''}
            `;
            tableBody.appendChild(row);
        });
    }

    document.getElementById('addEmployeeBtn').addEventListener('click', () => {
        document.getElementById('employeeModalTitle').textContent = "Thêm Nhân viên mới";
        document.getElementById('employeeForm').reset();
        document.getElementById('employeeId').value = '';
        document.getElementById('employeeGeneratedId').value = generateUniqueId();
        openModal('employeeModal');
    });

    window.saveEmployee = async () => {
        const id = document.getElementById('employeeId').value;
        const name = document.getElementById('employeeName').value.trim();
        const position = document.getElementById('employeePosition').value;
        const phone = document.getElementById('employeePhone').value.trim();
        const avatar = document.getElementById('employeeAvatar').value.trim() || `/images/icon.png`;

        if ((id && !canEdit) || (!id && !canAdd)) {
            showMessage('Bạn không có quyền thực hiện chức năng này.', 'error');
            return;
        }
        if (!name) {
            showMessage('Tên nhân viên không được để trống.', 'error');
            return;
        }

        try {
            if (id) {
                const index = staffData.findIndex(e => e.id == id);
                if (index !== -1) {
                    staffData[index] = { ...staffData[index], name, position, phone, avatar };
                }
            } else {
                const newId = parseInt(document.getElementById('employeeGeneratedId').value);
                staffData.push({ id: newId, name, position, phone, avatar });
            }
            await DataService.saveStaffData(staffData);
            showMessage(id ? 'Cập nhật hồ sơ thành công!' : 'Thêm hồ sơ thành công!', 'success');
            renderEmployeeTable();
            closeModal('employeeModal');
        } catch (error) {
            console.error('Lỗi khi lưu hồ sơ:', error);
            showMessage(`Đã xảy ra lỗi: ${error.message}`, 'error');
        }
    };

    document.querySelector('#employeeTable tbody').addEventListener('click', (e) => {
        const target = e.target.closest('button');
        if (!target) return;
        const id = parseInt(target.dataset.id);
        const employee = staffData.find(emp => emp.id === id);
        if (!employee) return;

        if (target.classList.contains('edit-btn')) {
            if (!canEdit) { showMessage('Bạn không có quyền sửa hồ sơ.', 'error'); return; }
            document.getElementById('employeeModalTitle').textContent = "Cập nhật thông tin";
            document.getElementById('employeeId').value = employee.id;
            document.getElementById('employeeGeneratedId').value = employee.id;
            document.getElementById('employeeName').value = employee.name;
            document.getElementById('employeePosition').value = employee.position;
            document.getElementById('employeePhone').value = employee.phone;
            document.getElementById('employeeAvatar').value = employee.avatar;
            openModal('employeeModal');
        } else if (target.classList.contains('delete-btn')) {
            if (!canDelete) { showMessage('Bạn không có quyền xóa hồ sơ.', 'error'); return; }
            showConfirmModal(`Bạn có chắc chắn muốn xóa nhân viên "${employee.name}"?`, async () => {
                try {
                    staffData = staffData.filter(emp => emp.id !== id);
                    await DataService.saveStaffData(staffData);
                    renderEmployeeTable();
                    if (searchedEmployeeId === id) {
                        document.getElementById('attendanceContent').style.display = 'none';
                        searchedEmployeeId = null;
                    }
                    showMessage('Xóa hồ sơ thành công!', 'success');
                } catch (error) {
                    console.error('Lỗi khi xóa hồ sơ:', error);
                    showMessage(`Lỗi: ${error.message}`, 'error');
                }
            });
        }
    });

    // === LOGIC CHUNG CHO BẢNG CA LÀM VIỆC (CHẤM CÔNG VÀ ĐĂNG KÝ) ===
    function renderShiftTable(tableId, startDate, isAttendance, employeeId = null) {
        const table = document.getElementById(tableId);
        const headerRow = table.querySelector('thead tr');
        const tableBody = table.querySelector('tbody');
        const weekDayNames = { 0: 'Chủ Nhật', 1: 'Thứ Hai', 2: 'Thứ Ba', 3: 'Thứ Tư', 4: 'Thứ Năm', 5: 'Thứ Sáu', 6: 'Thứ Bảy' };
        
        const dates = [];
        headerRow.innerHTML = '<th>Nhân viên</th>';
        let currentDate = new Date(startDate);
        for (let i = 0; i < 7; i++) {
            const dayOfWeek = currentDate.getDay();
            if (workDaysInWeek.includes(dayOfWeek)) {
                headerRow.innerHTML += `<th>${weekDayNames[dayOfWeek]}<br>(${formatDate(currentDate)})</th>`;
                dates.push(new Date(currentDate));
            }
            currentDate.setDate(currentDate.getDate() + 1);
        }
        
        tableBody.innerHTML = '';
        const employeeToRender = staffData.find(emp => emp.id === employeeId);
        if (!employeeToRender) {
            tableBody.innerHTML = `<tr><td colspan="${dates.length + 1}" style="text-align: center; color: #999;">Không tìm thấy nhân viên.</td></tr>`;
            return;
        }

        const employee = employeeToRender;
        const row = document.createElement('tr');
        row.dataset.employeeId = employee.id;
        let cellsHTML = dates.map(day => `<td data-day-key="${getDayKey(day)}"><div class="shift-cell-content"></div></td>`).join('');
        row.innerHTML = `
            <td><div class="employee-info">
                <img src="${employee.avatar}" alt="${employee.name}" class="employee-avatar">
                <div class="info"><h4 class="name">${employee.name}</h4><p class="position">${employee.position}</p></div>
            </div></td>
            ${cellsHTML}
        `;
        tableBody.appendChild(row);

        dates.forEach(day => {
            const dayKey = getDayKey(day);
            const cellContent = row.querySelector(`td[data-day-key="${dayKey}"] .shift-cell-content`);
            
            if (isAttendance) {
                const isToday = (dayKey === todayKey);
                const buttonsDisabled = !isToday ? 'disabled' : '';
                
                const registeredShiftsForDay = registeredShifts[employee.id]?.[dayKey] || [];
                const scheduleForDay = schedules[employee.id]?.[dayKey] || [];
                
                if (registeredShiftsForDay.length === 0) {
                    cellContent.innerHTML = `<span style="font-size: 12px; color: #999;">Không có ca</span>`;
                    return;
                }
                
                registeredShiftsForDay.forEach(regShiftTime => {
                    const [start24, end24] = regShiftTime.split('-').map(t => t.replace('h', ':'));
                    const actualShiftData = scheduleForDay.find(s => s.time === regShiftTime);
                    const status = actualShiftData?.status;
                    const statusText = { present: 'Có mặt', late: 'Đi trễ', absent: 'Vắng' }[status] || '';
                    
                    cellContent.innerHTML += `
                        <div class="shift-item">
                            ${status ? `<span class="status-badge ${status}">${statusText}</span>` : ''}
                            <div class="shift-time"><i class="fa-solid fa-clock"></i> ${formatTime12h(start24)} - ${formatTime12h(end24)}</div>
                            ${actualShiftData?.checkIn ? `<div class="time-entry"><span>Check-in:</span> <strong>${formatTime12h(actualShiftData.checkIn)}</strong></div>` : ''}
                            ${actualShiftData?.checkOut ? `<div class="time-entry"><span>Check-out:</span> <strong>${formatTime12h(actualShiftData.checkOut)}</strong></div>` : ''}
                            ${actualShiftData?.totalHours ? `<div class="total-hours">${actualShiftData.totalHours} giờ</div>` : ''}
                            <div class="time-entry-buttons">
                                <button class="btn check-in-btn" data-shift-time="${regShiftTime}" data-start-time="${start24}" ${buttonsDisabled} ${actualShiftData?.checkIn ? 'disabled' : ''}>Check-in</button>
                                <button class="btn check-out-btn" data-shift-time="${regShiftTime}" ${buttonsDisabled} ${!actualShiftData?.checkIn || actualShiftData?.checkOut ? 'disabled' : ''}>Check-out</button>
                                <button class="btn absent-btn" data-shift-time="${regShiftTime}" ${buttonsDisabled}>Vắng</button>
                            </div>
                        </div>
                    `;
                });
            } else { // Tab Đăng ký ca
                const shiftsForDay = registeredShifts[employee.id]?.[dayKey] || [];
                cellContent.classList.add('registration');
                
                (shiftSettings.shifts || []).forEach(shift => {
                    const shiftTime = `${shift.start.replace(':', 'h')}-${shift.end.replace(':', 'h')}`;
                    const isRegistered = shiftsForDay.includes(shiftTime);
                    cellContent.innerHTML += `
                        <label class="shift-reg-label">
                            <input type="checkbox" data-shift-time="${shiftTime}" ${isRegistered ? 'checked' : ''} ${isRegistrationLocked ? 'disabled' : ''}>
                            ${formatTime12h(shift.start)} - ${formatTime12h(shift.end)}
                        </label>
                    `;
                });
            }
        });
    }

    // === LOGIC CHUYỂN TAB ===
    document.querySelectorAll('.tab-button').forEach(button => {
        button.addEventListener('click', () => {
            document.querySelectorAll('.tab-button, .tab-content').forEach(el => el.classList.remove('active'));
            button.classList.add('active');
            document.getElementById(button.dataset.tab).classList.add('active');
            if (button.dataset.tab === 'attendance') {
                document.getElementById('attendanceContent').style.display = 'none';
                document.getElementById('employeeIdInput').value = '';
            } else if (button.dataset.tab === 'shift-registration') {
                document.getElementById('registrationContent').style.display = 'none';
                document.getElementById('regEmployeeIdInput').value = '';
                searchedRegEmployeeId = null;
            }
        });
    });

    // === LOGIC TAB CHẤM CÔNG ===
    function updateAttendanceWeekView(startDate) {
        const endDate = new Date(startDate);
        endDate.setDate(startDate.getDate() + 6);
        document.getElementById('weekInfo').textContent = `Tuần từ ${formatDate(startDate)} đến ${formatDate(endDate)}`;
        if (searchedEmployeeId) {
            renderShiftTable('shiftTable', startDate, true, searchedEmployeeId);
        }
    }

    document.getElementById('prevWeekBtn').addEventListener('click', () => {
        currentStartDate.setDate(currentStartDate.getDate() - 7);
        updateAttendanceWeekView(currentStartDate);
    });
    document.getElementById('nextWeekBtn').addEventListener('click', () => {
        currentStartDate.setDate(currentStartDate.getDate() + 7);
        updateAttendanceWeekView(currentStartDate);
    });
    document.getElementById('currentWeekBtn').addEventListener('click', () => {
        currentStartDate = startOfWeek(new Date());
        updateAttendanceWeekView(currentStartDate);
    });
    document.getElementById('searchEmployeeBtn').addEventListener('click', () => {
        const id = parseInt(document.getElementById('employeeIdInput').value);
        if (isNaN(id)) {
            showMessage('Vui lòng nhập ID hợp lệ.', 'error');
            return;
        }
        const employee = staffData.find(emp => emp.id === id);
        if (employee) {
            searchedEmployeeId = id;
            document.getElementById('searchedEmployeeAvatar').src = employee.avatar;
            document.getElementById('searchedEmployeeName').textContent = employee.name;
            document.getElementById('searchedEmployeePosition').textContent = employee.position;
            document.getElementById('attendanceContent').style.display = 'block';
            currentStartDate = startOfWeek(new Date());
            updateAttendanceWeekView(currentStartDate);
        } else {
            showMessage('Không tìm thấy nhân viên.', 'error');
            document.getElementById('attendanceContent').style.display = 'none';
            searchedEmployeeId = null;
        }
    });

    document.querySelector('#shiftTable tbody').addEventListener('click', async (e) => {
        const button = e.target.closest('button.btn');
        if (!button || !searchedEmployeeId) return;
    
        const dayKey = button.closest('td').dataset.dayKey;
        if (dayKey !== todayKey) {
            showMessage('Bạn chỉ có thể chấm công cho ngày hôm nay.', 'error');
            return;
        }
    
        const shiftTime = button.dataset.shiftTime;
        if (!schedules[searchedEmployeeId]) schedules[searchedEmployeeId] = {};
        if (!schedules[searchedEmployeeId][dayKey]) schedules[searchedEmployeeId][dayKey] = [];
        
        let shiftData = schedules[searchedEmployeeId][dayKey].find(s => s.time === shiftTime);
        if (!shiftData) {
            shiftData = { time: shiftTime };
            schedules[searchedEmployeeId][dayKey].push(shiftData);
        }
        
        const now = new Date();
        const currentTime24 = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
        
        if (button.classList.contains('check-in-btn')) {
            shiftData.checkIn = currentTime24;
            shiftData.status = getAttendanceStatus(currentTime24, button.dataset.startTime);
        } else if (button.classList.contains('check-out-btn')) {
            shiftData.checkOut = currentTime24;
            shiftData.totalHours = calculateTotalHours(shiftData.checkIn, shiftData.checkOut);
        } else if (button.classList.contains('absent-btn')) {
            shiftData.status = 'absent';
            delete shiftData.checkIn; delete shiftData.checkOut; delete shiftData.totalHours;
        }
        
        await DataService.saveSchedules(schedules);
        updateAttendanceWeekView(currentStartDate);
    });

    // === LOGIC TAB ĐĂNG KÝ CA ===
    function renderShiftRegistrationTable(startDate, employeeId = null) {
        const endDate = new Date(startDate);
        endDate.setDate(startDate.getDate() + 6);
        document.getElementById('regWeekInfo').textContent = `Tuần từ ${formatDate(startDate)} đến ${formatDate(endDate)}`;
        renderShiftTable('shiftRegTable', startDate, false, employeeId);
    }
    document.getElementById('searchRegEmployeeBtn').addEventListener('click', () => {
        const id = parseInt(document.getElementById('regEmployeeIdInput').value);
        if (isNaN(id)) {
            showMessage('Vui lòng nhập ID hợp lệ.', 'error'); return;
        }
        const employee = staffData.find(emp => emp.id === id);
        if (employee) {
            searchedRegEmployeeId = id;
            document.getElementById('regEmployeeAvatar').src = employee.avatar;
            document.getElementById('regEmployeeName').textContent = employee.name;
            document.getElementById('regEmployeePosition').textContent = employee.position;
            document.getElementById('registrationContent').style.display = 'block';

            const deadlineInfoEl = document.getElementById('deadlineInfo');
            if (isRegistrationLocked) {
                deadlineInfoEl.innerHTML = `<b>Đã hết hạn đăng ký ca. Hạn chót là: ${registrationDeadline.toLocaleString('vi-VN')}</b>`;
                deadlineInfoEl.style.color = 'var(--danger-color)';
            } else if (registrationDeadline) {
                deadlineInfoEl.innerHTML = `<i>Vui lòng hoàn tất đăng ký trước hạn chót: ${registrationDeadline.toLocaleString('vi-VN')}</i>`;
                deadlineInfoEl.style.color = '#666';
            } else {
                deadlineInfoEl.textContent = 'Vui lòng tích vào các ca bạn có thể làm và bấm Lưu.';
                deadlineInfoEl.style.color = '#666';
            }
            renderShiftRegistrationTable(currentRegWeekStartDate, searchedRegEmployeeId);
        } else {
            showMessage('Không tìm thấy nhân viên.', 'error');
            document.getElementById('registrationContent').style.display = 'none';
            searchedRegEmployeeId = null;
        }
    });
    
    document.getElementById('prevRegWeekBtn').addEventListener('click', () => {
        currentRegWeekStartDate.setDate(currentRegWeekStartDate.getDate() - 7);
        renderShiftRegistrationTable(currentRegWeekStartDate, searchedRegEmployeeId);
    });
    document.getElementById('nextRegWeekBtn').addEventListener('click', () => {
        currentRegWeekStartDate.setDate(currentRegWeekStartDate.getDate() + 7);
        renderShiftRegistrationTable(currentRegWeekStartDate, searchedRegEmployeeId);
    });
    document.getElementById('nextWeekRegBtn').addEventListener('click', () => {
        const nextWeek = new Date();
        nextWeek.setDate(nextWeek.getDate() + 7);
        currentRegWeekStartDate = startOfWeek(nextWeek);
        renderShiftRegistrationTable(currentRegWeekStartDate, searchedRegEmployeeId);
    });
    
    document.getElementById('saveShiftRegBtn').addEventListener('click', async () => {
        if (isRegistrationLocked) {
            showMessage('Đã quá hạn đăng ký ca làm việc. Không thể lưu.', 'error');
            return;
        }
        if (!searchedRegEmployeeId) return;

        const employeeId = searchedRegEmployeeId;
        if (!registeredShifts[employeeId]) registeredShifts[employeeId] = {};
        
        document.querySelectorAll('#shiftRegTable tbody tr .shift-cell-content.registration').forEach(cell => {
            const dayKey = cell.closest('td').dataset.dayKey;
            const registeredForDay = [];
            cell.querySelectorAll('input[type="checkbox"]:checked').forEach(checkbox => {
                registeredForDay.push(checkbox.dataset.shiftTime);
            });
            if (registeredForDay.length > 0) {
                registeredShifts[employeeId][dayKey] = registeredForDay;
            } else {
                delete registeredShifts[employeeId][dayKey];
            }
        });
        
        await DataService.saveRegisteredShifts(registeredShifts);
        showMessage('Đăng ký ca làm việc đã được lưu thành công!', 'success');
    });
    
    // === KHỞI TẠO BAN ĐẦU ===
    renderEmployeeTable();
});