document.addEventListener('DOMContentLoaded', async () => {
    // ================= KHAI BÁO BIẾN TOÀN TRANG =================
    const userRole = sessionStorage.getItem('userRole');
    const loggedInUser = sessionStorage.getItem('loggedInUser');
    
    // BIẾN CHO CÁC TAB CÀI ĐẶT
    let priceLists = {};
    let holidays = [];
    let userPermissions = {};
    let editorInstances = []; // Di chuyển lên đây

    // CÁC BIẾN DOM DÙNG NHIỀU NƠI
    const navLinks = document.querySelectorAll('.settings-nav a');
    const sections = document.querySelectorAll('.settings-section');
    
    // === BIẾN DOM CHO CÀI ĐẶT BILLING ===
    const timeSlotsContainer = document.getElementById('time-slots-container');
    const priceListForm = document.getElementById('price-list-form');

    // === BIẾN DOM CHO CÀI ĐẶT CA LÀM VIỆC (SHIFTS) ===
    const shiftsContainer = document.getElementById('shifts-list-container');
    const shiftSettingsForm = document.getElementById('shift-settings-form');

    // === BIẾN DOM CHO QUẢN LÝ NHÂN VIÊN (STAFF) ===
    const staffModal = document.getElementById('staff-modal');
    const staffForm = document.getElementById('staff-form');
    const staffTableBody = document.getElementById('staff-table-body');
    const addStaffBtn = document.getElementById('add-staff-btn');

    // === BIẾN DOM CHO TRÌNH CHỈNH SỬA TRỢ GIÚP (HELP EDITOR) ===
    const helpEditorContainer = document.getElementById('help-editor-container');
    const addSectionBtn = document.getElementById('add-help-section-btn');
    const saveHelpBtn = document.getElementById('save-help-content-btn');
    
    // === BIẾN DOM CHO HẠNG THÀNH VIÊN (MEMBERSHIP) ===
    const tiersContainer = document.getElementById('membership-tiers-container');
    const addTierBtn = document.getElementById('add-tier-btn');
    const saveTiersBtn = document.getElementById('save-tiers-btn');

    // === BIẾN CẤU HÌNH PHÂN QUYỀN (PERMISSIONS) ===
    const allFeatures = [
        { id: 'quanly_ban', name: 'Quản lý Bàn', subFeatures: [ { id: 'access', name: 'Truy cập trang' }, { id: 'can_add', name: 'Thêm bàn mới' }, { id: 'can_edit', name: 'Sửa thông tin bàn' }, { id: 'can_delete', name: 'Xóa bàn' }, { id: 'view_tab_menu', name: 'Xem tab Thực đơn' }, { id: 'view_tab_saved_bills', name: 'Xem tab Hóa đơn đã lưu' }, ], },
        { id: 'quanly_thuchi', name: 'Quản lý Thu Chi', subFeatures: [ { id: 'access', name: 'Truy cập trang' }, { id: 'can_add_income', name: 'Lập phiếu thu' }, { id: 'can_add_expense', name: 'Lập phiếu chi' }, { id: 'can_edit', name: 'Sửa phiếu thu/chi' }, { id: 'can_delete', name: 'Xóa phiếu thu/chi' }, ], },
        { id: 'quanly_kho', name: 'Quản lý Kho', subFeatures: [ { id: 'access', name: 'Truy cập trang' }, { id: 'view_tab_kho', name: 'Lịch sử nhập kho' }, { id: 'can_add', name: 'Thêm sản phẩm' }, { id: 'can_add_kho', name: 'Nhập kho' }, { id: 'can_edit', name: 'Sửa sản phẩm' }, { id: 'can_delete', name: 'Xóa sản phẩm' }, ], },
        { id: 'quanly_nhanvien', name: 'Quản lý Nhân viên', subFeatures: [ { id: 'access', name: 'Truy cập trang' }, { id: 'can_add', name: 'Thêm nhân viên' }, { id: 'can_edit', name: 'Sửa thông tin nhân viên' }, { id: 'can_delete', name: 'Xóa nhân viên' }, { id: 'view_tab_quanlynhanvien', name: 'Xem tab Quản lý nhân viên' }, { id: 'view_tab_chamcong', name: 'Xem tab Chấm công' }, { id: 'view_tab_dangkyca', name: 'Xem tab Đăng ký ca' }, ], },
        { id: 'baocao_tonghop', name: 'Báo cáo Tổng hợp', subFeatures: [{ id: 'access', name: 'Truy cập trang' }] },
        { id: 'cai_dat', name: 'Cài đặt Hệ thống', subFeatures: [{ id: 'access', name: 'Truy cập trang' }], },
        { id: 'quanly_khachhang', name: 'Quản lý Khách hàng', subFeatures: [ { id: 'access', name: 'Truy cập trang' }, { id: 'can_add', name: 'Thêm khách hàng' }, { id: 'can_edit', name: 'Sửa khách hàng' }, { id: 'can_delete', name: 'Xóa khách hàng' }, ], },
        { id: 'quanly_datban', name: 'Quản lý Đặt bàn', subFeatures: [ { id: 'access', name: 'Truy cập trang' }, { id: 'can_add', name: 'Tạo lịch đặt mới' }, { id: 'can_cancel', name: 'Hủy lịch đặt' }, ], },
    ];
    // =============================================================

    // Các hàm quản lý modal chung
    function openModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'flex';
        }
    }

    function closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'none';
        }
    }
    
    async function checkPageAccess() {
        const userRole = sessionStorage.getItem('userRole');

        if (userRole === 'admin') {
            return; 
        }

        if (userRole === 'user') {
            try {
                const permissions = await DataService.getPermissions();
                if (permissions && permissions['cai_dat'] && permissions['cai_dat'].access) {
                    return;
                }
            } catch (e) {
                console.error("Lỗi khi kiểm tra quyền truy cập:", e);
            }
        }

        document.body.style.display = 'none';
        alert('Bạn không có quyền truy cập chức năng này.');
        window.location.href = '/index/index.html';
    }

    async function checkUserPermission(featureId) {
        const userRole = sessionStorage.getItem('userRole');
        if (userRole === 'admin') return true;
        if (userRole === 'user') {
            try {
                const permissions = await DataService.getPermissions();
                return permissions[featureId] && permissions[featureId].access === true;
            } catch (e) {
                console.error("Lỗi khi kiểm tra quyền:", e);
                return false;
            }
        }
        return false;
    }

    // ========== KHỞI TẠO TRANG ==========
    await checkPageAccess(); 
    
    navLinks.forEach(link => {
        link.addEventListener('click', async (e) => {
            e.preventDefault();
            const tabId = link.getAttribute('data-tab');

            if ((tabId === 'permissions' || tabId === 'staff') && userRole !== 'admin') {
                alert('Bạn không có quyền truy cập chức năng này.');
                return;
            }

            navLinks.forEach(nav => nav.classList.remove('active'));
            sections.forEach(sec => sec.classList.remove('active'));
            link.classList.add('active');
            document.getElementById(tabId).classList.add('active');

            if (tabId === 'permissions') {
                await loadPermissions();
                renderPermissionsTable();
            } else if (tabId === 'staff') {
                await renderStaffTable();
            } else if (tabId === 'help-editor') {
                await loadHelpEditor();
            } else if (tabId === 'billing') {
                await initBillingData(); 
                renderPriceLists();
                renderHolidays();
            } else if (tabId === 'shifts') {
                await loadShiftSettings();
            } else if (tabId === 'expense-categories') {
                await renderExpenseCategoryTable();
            } else if (tabId === 'membership') {
                await loadMembershipTiers();
            }
        });
    });

    // === LOGIC LƯU VÀ TẢI DỮ LIỆU CÀI ĐẶT CHUNG ===
    const forms = document.querySelectorAll('form:not(#staff-form):not(#shift-settings-form):not(#price-list-form):not(#holiday-form):not(#expense-category-form):not(#payment-settings-form)');
    forms.forEach(form => {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const settings = {};

            if (form.id === 'invoice-form') {
                form.querySelectorAll('input:not([type="checkbox"]):not([type="file"]), textarea, select').forEach(input => {
                    settings[input.name] = input.value;
                });
                form.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
                    settings[checkbox.name] = checkbox.checked;
                });

                const logoInput = form.querySelector('#logo-upload');
                if (logoInput.files && logoInput.files[0]) {
                    try {
                        const file = logoInput.files[0];
                        const logoDataUrl = await new Promise((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onload = () => resolve(reader.result);
                            reader.onerror = error => reject(error);
                            reader.readAsDataURL(file);
                        });
                        settings['logo-data-url'] = logoDataUrl;
                    } catch (error) {
                        console.error("Lỗi khi đọc file logo:", error);
                        alert("Đã xảy ra lỗi khi tải lên logo. Vui lòng thử lại.");
                        return;
                    }
                } else {
                    const oldSettings = await DataService.getInvoiceFormSettings();
                    if(oldSettings && oldSettings['logo-data-url']) {
                       settings['logo-data-url'] = oldSettings['logo-data-url'];
                    }
                }
                await DataService.saveInvoiceFormSettings(settings);

            } else if (form.id === 'general-form') { 
                const formData = new FormData(form);
                formData.forEach((value, key) => { settings[key] = value; });
                await DataService.saveGeneralFormSettings(settings);
            }

            alert('Cài đặt đã được lưu thành công!');

            if (form.id === 'general-form') {
                await updateStoreInfo();
            }
        });
    });

    document.getElementById('payment-settings-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const settings = {
            bankId: document.getElementById('bank-id').value.trim(),
            accountName: document.getElementById('account-name').value.trim(),
            accountNumber: document.getElementById('account-number').value.trim(),
        };
        if (!settings.bankId || !settings.accountName || !settings.accountNumber) {
            alert('Vui lòng điền đầy đủ thông tin thanh toán.');
            return;
        }
        await DataService.savePaymentSettings(settings);
        alert('Đã lưu cài đặt thanh toán thành công!');
    });
    
    async function loadSettings() {
        for (const form of forms) {
            let savedData;
            if (form.id === 'general-form') {
                savedData = await DataService.getGeneralFormSettings();
            } else if (form.id === 'invoice-form') {
                savedData = await DataService.getInvoiceFormSettings();
            }

            if (savedData && Object.keys(savedData).length > 0) {
                for (const key in savedData) {
                    const inputs = form.querySelectorAll(`[name="${key}"]`);
                    if (inputs.length > 0) {
                        inputs.forEach(input => {
                            const type = input.type;
                            const value = savedData[key];
                            if (type === 'checkbox') input.checked = value;
                            else if (type === 'radio') {
                                if (input.value === value) input.checked = true;
                            } else input.value = value;
                        });
                    }
                }
            }
        }

        const paymentSettings = await DataService.getPaymentSettings();
        if (paymentSettings) {
            document.getElementById('bank-id').value = paymentSettings.bankId || '';
            document.getElementById('account-name').value = paymentSettings.accountName || '';
            document.getElementById('account-number').value = paymentSettings.accountNumber || '';
        }
    }
    
    await loadSettings();
    await configureUIAccess();
    
    // === START: SHIFT SETTINGS LOGIC ===
    function renderShiftItem(shift = { start: '', end: '' }) {
        const shiftDiv = document.createElement('div');
        shiftDiv.className = 'shift-item';
        shiftDiv.innerHTML = `
            <input type="time" class="shift-start" value="${shift.start}" required>
            <span>đến</span>
            <input type="time" class="shift-end" value="${shift.end}" required>
            <button type="button" class="btn-delete-shift" title="Xóa ca này">&times;</button>
        `;
        shiftDiv.querySelector('.btn-delete-shift').addEventListener('click', () => shiftDiv.remove());
        shiftsContainer.appendChild(shiftDiv);
    }

    async function loadShiftSettings() {
        const settings = await DataService.getShiftSettings();
        const defaultSettings = {
            workDays: ['1', '2', '3', '4', '5'],
            shifts: [
                { start: '09:00', end: '13:00' }, { start: '13:00', end: '17:00' },
                { start: '17:00', end: '21:00' }, { start: '21:00', end: '01:00' },
            ],
            registrationDeadline: ''
        };
        const finalSettings = (settings && settings.shifts) ? settings : defaultSettings;
        
        shiftSettingsForm.querySelectorAll('input[name="workDay"]').forEach(cb => {
            cb.checked = (finalSettings.workDays || []).includes(cb.value);
        });
        
        shiftsContainer.innerHTML = ''; 
        (finalSettings.shifts || []).forEach(renderShiftItem);
        
        if (finalSettings.registrationDeadline) {
            document.getElementById('registration-deadline').value = finalSettings.registrationDeadline;
        }
    }

    async function saveShiftSettings(e) {
        e.preventDefault();
        const workDays = Array.from(shiftSettingsForm.querySelectorAll('input[name="workDay"]:checked')).map(cb => cb.value);
        const shifts = [];
        shiftsContainer.querySelectorAll('.shift-item').forEach(item => {
            const start = item.querySelector('.shift-start').value;
            const end = item.querySelector('.shift-end').value;
            if (start && end) shifts.push({ start, end });
        });
        
        const registrationDeadline = document.getElementById('registration-deadline').value;
        const settings = { workDays, shifts, registrationDeadline };
        
        await DataService.saveShiftSettings(settings);
        alert('Đã lưu cài đặt ca làm việc thành công!');
    }

    document.getElementById('add-shift-btn').addEventListener('click', () => renderShiftItem());
    shiftSettingsForm.addEventListener('submit', saveShiftSettings);
    // === END: SHIFT SETTINGS LOGIC ===

    async function configureUIAccess() {
        const permissionMap = {
            'quanly_ban.html': 'quanly_ban', 'quanly_thuchi.html': 'quanly_thuchi',
            'quanly_kho.html': 'quanly_kho', 'quanly_nhanvien.html': 'quanly_nhanvien',
            'baocao_doanhthu.html': 'baocao_doanhthu', 'baocao_thongke.html': 'baocao_thongke',
            'baocao_loinhuan.html': 'baocao_loinhuan', 'cai_dat.html': 'cai_dat',
        };
        for (const link of document.querySelectorAll('.main-nav a')) {
            const featureId = permissionMap[link.getAttribute('href')];
            if (featureId && !(await checkUserPermission(featureId))) {
                link.parentElement.style.display = 'none';
            }
        }
        document.getElementById('nav-staff-management').style.display = 'block';
    }

    //============== START: STAFF MANAGEMENT LOGIC ==============
    async function renderStaffTable() {
        try {
            const accounts = await DataService.getStaffAccounts();
            staffTableBody.innerHTML = '';
            if (!accounts || accounts.length === 0) return;

            accounts.forEach((account, index) => {
                const isPrimaryAdmin = index === 0 && account.role === 'admin';
                const deleteButtonDisabled = isPrimaryAdmin ? 'disabled' : '';
                
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${index + 1}</td>
                    <td>${account.username} ${isPrimaryAdmin ? '(Gốc)' : ''}</td>
                    <td>${account.role === 'admin' ? 'Quản trị viên' : 'Nhân viên'}</td>
                    <td class="actions-cell">
                        <button class="btn-edit" data-id="${account.id}" data-username="${account.username}" data-role="${account.role}" data-is-primary="${isPrimaryAdmin}"><i class="fa-solid fa-pencil-alt"></i></button>
                        <button class="btn-delete" data-id="${account.id}" ${deleteButtonDisabled}><i class="fa-solid fa-trash"></i></button>
                    </td>
                `;
                staffTableBody.appendChild(row);
            });
        } catch (error) {
            console.error("Lỗi khi tải danh sách nhân viên:", error);
            alert('Không thể tải danh sách nhân viên: ' + error.message);
        }
    }

    function setupStaffModal(data = null) {
        staffForm.reset();
        document.getElementById('staff-id').value = '';
        
        const modalTitle = document.getElementById('modal-title');
        const passwordInput = document.getElementById('staff-password');
        const roleSelect = document.getElementById('staff-role');
        const roleMessage = document.getElementById('staff-role-message');
        document.getElementById('modal-message').textContent = '';
        
        roleSelect.disabled = false;
        roleMessage.style.display = 'none';

        if (data) { // Edit mode
            modalTitle.textContent = 'Chỉnh sửa Nhân viên';
            document.getElementById('staff-id').value = data.id;
            document.getElementById('staff-username').value = data.username;
            document.getElementById('staff-role').value = data.role;
            passwordInput.placeholder = "Để trống nếu không muốn đổi mật khẩu";
            passwordInput.required = false;

            if (data.isPrimary) {
                roleSelect.disabled = true;
                roleMessage.style.display = 'block';
            }
        } else { // Add mode
            modalTitle.textContent = 'Thêm Nhân viên Mới';
            passwordInput.placeholder = "Nhập mật khẩu";
            passwordInput.required = true;
        }
        
        openModal('staff-modal');
    }

    addStaffBtn.addEventListener('click', () => setupStaffModal());
    document.getElementById('close-staff-modal-btn').addEventListener('click', () => closeModal('staff-modal'));

    staffForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const staffId = document.getElementById('staff-id').value;
        const username = document.getElementById('staff-username').value.trim();
        const password = document.getElementById('staff-password').value;
        const role = document.getElementById('staff-role').value;
        const modalMessage = document.getElementById('modal-message');

        try {
            modalMessage.textContent = '';
            if (staffId) {
                const updateData = { username, role };
                if (password) {
                    updateData.password = password;
                }
                await DataService.updateAccount(staffId, updateData);
                alert('Cập nhật nhân viên thành công!');
            } else {
                await DataService.createAccount({ username, password, role });
                alert('Thêm nhân viên mới thành công!');
            }
            
            closeModal('staff-modal');
            await renderStaffTable();
        } catch (error) {
            console.error("Lỗi khi lưu nhân viên:", error);
            modalMessage.textContent = error.message;
        }
    });

    staffTableBody.addEventListener('click', async (e) => {
        const editButton = e.target.closest('.btn-edit');
        const deleteButton = e.target.closest('.btn-delete');

        if (editButton) {
            const data = {
                id: editButton.dataset.id,
                username: editButton.dataset.username,
                role: editButton.dataset.role,
                isPrimary: editButton.dataset.isPrimary === 'true'
            };
            setupStaffModal(data);
        }

        if (deleteButton) {
            const staffId = deleteButton.dataset.id;
             const accounts = await DataService.getStaffAccounts();
            if (accounts && accounts.length > 0 && staffId === accounts[0].id) {
                 alert('Không thể xóa tài khoản quản trị viên gốc.');
                 return;
            }
            
            if (confirm('Bạn có chắc chắn muốn xóa nhân viên này không?')) {
                try {
                    await DataService.deleteAccount(staffId);
                    alert('Xóa nhân viên thành công!');
                    await renderStaffTable();
                } catch (error) {
                    console.error("Lỗi khi xóa nhân viên:", error);
                    alert(error.message);
                }
            }
        }
    });
    //============== END: STAFF MANAGEMENT LOGIC ==============

    // === START: HELP PAGE EDITOR LOGIC ===
    async function createHelpEditorItem(item = { title: '', content: '' }, index, isExpanded = false) {
         const div = document.createElement('div');
        div.className = `help-editor-item ${isExpanded ? '' : 'collapsed'}`;
        div.setAttribute('data-index', index);
        const editorId = `editor-${Date.now()}-${index}`;
        div.innerHTML = `
            <div class="help-editor-header">
                <h4 class="header-title">${item.title || 'Mục mới'}</h4>
                <div class="header-controls">
                    <i class="fa-solid fa-chevron-down toggle-icon"></i>
                    <button class="btn-delete-section" title="Xóa mục này">🗑️</button>
                </div>
            </div>
            <div class="help-editor-content">
                <div class="form-group">
                    <label>Tiêu đề mục</label>
                    <input type="text" class="help-item-title" value="${item.title}">
                </div>
                <div class="form-group">
                    <label>Nội dung</label>
                    <div id="${editorId}">${item.content}</div>
                </div>
            </div>
        `;
        div.querySelector('.btn-delete-section').addEventListener('click', (e) => {
            e.stopPropagation();
            if (confirm('Bạn có chắc muốn xóa mục này?')) {
                const editor = editorInstances[index];
                if (editor) { editor.destroy(); editorInstances[index] = null; }
                div.remove();
            }
        });
        div.querySelector('.help-editor-header').addEventListener('click', () => {
            div.classList.toggle('collapsed');
        });
        const titleInput = div.querySelector('.help-item-title');
        titleInput.addEventListener('input', () => {
            div.querySelector('.header-title').textContent = titleInput.value || 'Mục mới';
        });
        helpEditorContainer.appendChild(div);
        try {
            const editor = await ClassicEditor.create(document.querySelector(`#${editorId}`));
            editorInstances[index] = editor;
        } catch (error) { console.error(`Lỗi khởi tạo editor #${editorId}:`, error); }
    }

    async function loadHelpEditor() {
        helpEditorContainer.innerHTML = '';
        editorInstances.forEach(editor => editor && editor.destroy());
        editorInstances = [];
        let content = [];
        
        const storedContent = await DataService.getHelpContent();
        const defaultHelpContent = [
            { title: 'Giới thiệu', content: '<p>Chào mừng bạn đến với phần mềm quản lý quán Bi-a OXU.</p>' },
            { title: 'Quản lý bàn', content: '<ul><li>Để bắt đầu, hãy vào mục <strong>Quản lý bàn</strong>.</li><li>Nhấn vào bàn trống để bắt đầu tính giờ.</li></ul>' }
        ];
        content = (storedContent && storedContent.length > 0) ? storedContent : defaultHelpContent;

        await Promise.all(content.map((item, index) => createHelpEditorItem(item, index, false)));
    }

    addSectionBtn.addEventListener('click', () => {
        const newIndex = helpEditorContainer.children.length;
        createHelpEditorItem({ title: '', content: '' }, newIndex, true);
    });
    
    saveHelpBtn.addEventListener('click', async () => {
        const items = [];
        helpEditorContainer.querySelectorAll('.help-editor-item').forEach((itemEl, idx) => {
             const titleInput = itemEl.querySelector('.help-item-title');
            const editor = editorInstances[idx];
            if (titleInput && titleInput.value && editor) {
                items.push({ title: titleInput.value, content: editor.getData() });
            }
            itemEl.classList.add('collapsed');
        });
        await DataService.saveHelpContent(items);
        alert('Đã lưu nội dung trang Trợ giúp thành công!');
    });
    // === END: HELP PAGE EDITOR LOGIC ===

    // === START: PERMISSIONS LOGIC ===
    async function loadPermissions() {
        userPermissions = await DataService.getPermissions() || {};
    }

    function renderPermissionsTable() {
        const tableBody = document.getElementById('permissions-table-body');
        tableBody.innerHTML = '';
        allFeatures.forEach(feature => {
            const row = document.createElement('tr');

            const featureNameCell = document.createElement('td');
            featureNameCell.className = 'feature-name-cell';
            featureNameCell.innerHTML = `<strong>${feature.name}</strong>`;
            row.appendChild(featureNameCell);

            const subFeaturesCell = document.createElement('td');
            const subFeaturesContainer = document.createElement('div');
            subFeaturesContainer.className = 'sub-features-container';

            feature.subFeatures.forEach(subFeature => {
                const hasAccess = userPermissions[feature.id] && userPermissions[feature.id][subFeature.id] === true;
                
                const subFeatureLabel = document.createElement('label');
                subFeatureLabel.className = 'permission-item';
                
                subFeatureLabel.innerHTML = `
                    <input type="checkbox" data-feature-id="${feature.id}" data-sub-feature-id="${subFeature.id}" ${hasAccess ? 'checked' : ''}>
                    <span>${subFeature.name}</span>
                `;
                subFeaturesContainer.appendChild(subFeatureLabel);
            });

            subFeaturesCell.appendChild(subFeaturesContainer);
            row.appendChild(subFeaturesCell);
            tableBody.appendChild(row);
        });
    }
        
    document.getElementById('permissions-table-body').addEventListener('change', (event) => {
        if (event.target.type === 'checkbox') {
            const featureId = event.target.dataset.featureId;
            const subFeatureId = event.target.dataset.subFeatureId;
            if (!userPermissions[featureId]) userPermissions[featureId] = {};
            userPermissions[featureId][subFeatureId] = event.target.checked;
        }
    });

    document.getElementById('save-permissions-btn').addEventListener('click', async () => {
        await DataService.savePermissions(userPermissions);
        alert('Đã lưu cài đặt phân quyền thành công!');
    });
    // === END: PERMISSIONS LOGIC ===

    // === START: MEMBERSHIP TIERS LOGIC ===
    function renderTierItem(tier = { id: `tier-${Date.now()}`, name: '', threshold: 0 }) {
        const tierDiv = document.createElement('div');
        tierDiv.className = 'tier-item';
        tierDiv.setAttribute('data-id', tier.id);
        tierDiv.style.cssText = 'display: flex; gap: 15px; align-items: center; margin-bottom: 10px; padding: 10px; border: 1px solid #ddd; border-radius: 8px;';
        tierDiv.innerHTML = `
            <div class="form-group" style="flex: 1; margin: 0;">
                <label>Tên Hạng</label>
                <input type="text" class="tier-name" value="${tier.name}" placeholder="VD: Bạc, Vàng...">
            </div>
            <div class="form-group" style="flex: 1; margin: 0;">
                <label>Ngưỡng chi tiêu tối thiểu (VNĐ)</label>
                <input type="number" class="tier-threshold" value="${tier.threshold}" min="0" placeholder="VD: 5000000">
            </div>
            <button type="button" class="btn-delete-shift" title="Xóa hạng này" style="align-self: flex-end; margin-bottom: 5px;">&times;</button>
        `;
        tierDiv.querySelector('.btn-delete-shift').addEventListener('click', (e) => {
            if (confirm('Bạn có chắc muốn xóa hạng này?')) {
                e.target.closest('.tier-item').remove();
            }
        });
        tiersContainer.appendChild(tierDiv);
    }

    async function loadMembershipTiers() {
        const storedTiers = await DataService.getMembershipTiers();
        tiersContainer.innerHTML = '';

        const defaultTier = { id: 'default', name: 'Thường', threshold: 0 };
        const defaultTierDiv = document.createElement('div');
        defaultTierDiv.setAttribute('data-id', defaultTier.id);
        defaultTierDiv.style.cssText = 'display: flex; gap: 15px; align-items: center; margin-bottom: 10px; padding: 10px; background-color: #f0f4f8; border-radius: 8px;';
        defaultTierDiv.innerHTML = `
            <div style="flex: 1;"><strong>${defaultTier.name}</strong> (Mặc định)</div>
            <div style="flex: 1;">Ngưỡng chi tiêu: <strong>0đ</strong></div>
            <div style="width: 42px;"></div>
        `;
        tiersContainer.appendChild(defaultTierDiv);

        if (Array.isArray(storedTiers)) {
            storedTiers
                .filter(t => t.id !== 'default')
                .forEach(renderTierItem);
        } else {
            const exampleTiers = [
                {id: 'tier-1', name: 'Bạc', threshold: 5000000},
                {id: 'tier-2', name: 'Vàng', threshold: 15000000}
            ];
            exampleTiers.forEach(renderTierItem);
        }
    }

    async function saveMembershipTiers() {
        const tierItems = tiersContainer.querySelectorAll('.tier-item');
        let tiersToSave = [];
        let hasError = false;

        tierItems.forEach(item => {
            const id = item.dataset.id;
            const name = item.querySelector('.tier-name').value.trim();
            const threshold = parseInt(item.querySelector('.tier-threshold').value, 10);
            if (!name || isNaN(threshold)) {
                alert('Tên hạng không được để trống và ngưỡng chi tiêu phải là một con số.');
                hasError = true;
            }
            if(!hasError) tiersToSave.push({ id, name, threshold });
        });

        if (hasError) return;
        tiersToSave.sort((a, b) => b.threshold - a.threshold);

        await DataService.saveMembershipTiers(tiersToSave);
        alert('Đã lưu cài đặt hạng thành viên thành công!');
        await loadMembershipTiers();
    }

    addTierBtn.addEventListener('click', () => renderTierItem());
    saveTiersBtn.addEventListener('click', saveMembershipTiers);
    // === END: MEMBERSHIP TIERS LOGIC ===

    // === START: PRICE LIST & HOLIDAY MANAGEMENT LOGIC ===
    async function initBillingData() {
        const loadedPriceLists = await DataService.getPriceLists();
        
        if (Array.isArray(loadedPriceLists) || typeof loadedPriceLists !== 'object' || loadedPriceLists === null) {
            priceLists = {};
        } else {
            priceLists = loadedPriceLists;
        }

        holidays = await DataService.getHolidays();
    }
    
    async function savePriceLists() {
        await DataService.savePriceLists(priceLists);
    }
    async function saveHolidays() {
        await DataService.saveHolidays(holidays);
    }

    function renderPriceLists() {
        const tableBody = document.getElementById('price-list-table-body');
        tableBody.innerHTML = '';
        if (Object.keys(priceLists).length === 0) {
            tableBody.innerHTML = '<tr><td colspan="3" style="text-align: center;">Chưa có bảng giá nào.</td></tr>';
            return;
        }
        for (const id in priceLists) {
            const list = priceLists[id];
            tableBody.insertAdjacentHTML('beforeend', `
                <tr>
                    <td>${list.name}</td>
                    <td>${new Intl.NumberFormat('vi-VN').format(list.basePrice)}đ</td>
                    <td class="actions-cell">
                        <button class="btn-edit" onclick="setupPriceListModal('${id}')" title="Sửa"><i class="fa-solid fa-pencil-alt"></i></button>
                        <button class="btn-delete" onclick="deletePriceList('${id}')" title="Xóa"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `);
        }
    }
    function renderHolidays() {
        const tableBody = document.getElementById('holiday-table-body');
        tableBody.innerHTML = '';
        if (holidays.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="2" style="text-align: center;">Chưa có ngày lễ nào được thêm.</td></tr>';
            return;
        }
        holidays.sort().forEach(date => {
            tableBody.insertAdjacentHTML('beforeend', `
                <tr>
                    <td>${date}</td>
                    <td class="actions-cell">
                        <button class="btn-delete" onclick="deleteHoliday('${date}', this)" title="Xóa"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `);
        });
    }

    window.setupPriceListModal = function (id = null) {
        priceListForm.reset();
        timeSlotsContainer.innerHTML = '';
        document.getElementById('price-list-id').value = '';
        if (id && priceLists[id]) {
            const list = priceLists[id];
            document.getElementById('price-list-modal-title').textContent = 'Chỉnh sửa Bảng giá';
            document.getElementById('price-list-id').value = id;
            document.getElementById('price-list-name').value = list.name;
            document.getElementById('base-price').value = list.basePrice;
            document.getElementById('weekend-multiplier').value = list.weekendMultiplier || 1.0;
            document.getElementById('holiday-multiplier').value = list.holidayMultiplier || 1.0;
            if(list.timeSlots) list.timeSlots.forEach(addTimeSlot);
        } else {
            document.getElementById('price-list-modal-title').textContent = 'Thêm Bảng giá mới';
        }
        openModal('price-list-modal');
    }
    function addTimeSlot(slot = { from: '', to: '', price: '' }) {
        const slotDiv = document.createElement('div');
        slotDiv.className = 'time-slot-item';
        slotDiv.style.cssText = 'display: flex; gap: 10px; align-items: center; margin-bottom: 10px;';
        slotDiv.innerHTML = `
            <input type="time" class="slot-from" value="${slot.from}" required style="flex: 1; padding: 8px;">
            <span>-</span>
            <input type="time" class="slot-to" value="${slot.to}" required style="flex: 1; padding: 8px;">
            <input type="number" class="slot-price" value="${slot.price}" placeholder="Giá/giờ" required style="flex: 1; padding: 8px;">
            <button type="button" class="btn-delete-section" style="font-size: 16px;">&times;</button>
        `;
        slotDiv.querySelector('.btn-delete-section').addEventListener('click', () => slotDiv.remove());
        timeSlotsContainer.appendChild(slotDiv);
    }

    document.getElementById('add-price-list-btn').addEventListener('click', () => setupPriceListModal());
    document.getElementById('close-price-list-modal-btn').addEventListener('click', () => closeModal('price-list-modal'));
    document.getElementById('add-time-slot-btn').addEventListener('click', () => addTimeSlot());

    priceListForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const basePriceInput = document.getElementById('base-price');
        const basePrice = parseFloat(basePriceInput.value);

        if (isNaN(basePrice) || basePrice < 0) {
            alert("Giá cơ bản không hợp lệ. Vui lòng nhập một số không âm.");
            basePriceInput.focus();
            return;
        }

        const timeSlots = [];
        let validationPassed = true;
        document.querySelectorAll('.time-slot-item').forEach(item => {
            if (!validationPassed) return;

            const fromInput = item.querySelector('.slot-from');
            const toInput = item.querySelector('.slot-to');
            const priceInput = item.querySelector('.slot-price');

            const from = fromInput.value;
            const to = toInput.value;
            const price = parseFloat(priceInput.value);

            if (from && to && from >= to) {
                alert(`Lỗi khung giờ: Thời gian kết thúc (${to}) phải sau thời gian bắt đầu (${from}).`);
                toInput.focus();
                validationPassed = false;
            }

            if (isNaN(price) || price < 0) {
                alert("Giá trong khung giờ đặc biệt không hợp lệ. Vui lòng nhập một số không âm.");
                priceInput.focus();
                validationPassed = false;
            }
            
            if(validationPassed) {
                timeSlots.push({ from, to, price });
            }
        });

        if (!validationPassed) return;

        const id = document.getElementById('price-list-id').value || `pl-${Date.now()}`;
        const name = document.getElementById('price-list-name').value.trim();

        priceLists[id] = {
            name: name,
            basePrice: basePrice,
            timeSlots: timeSlots,
            weekendMultiplier: parseFloat(document.getElementById('weekend-multiplier').value) || 1.0,
            holidayMultiplier: parseFloat(document.getElementById('holiday-multiplier').value) || 1.0
        };

        await savePriceLists();
        renderPriceLists();
        closeModal('price-list-modal');
    });

    window.deletePriceList = async function(id) {
        if (confirm(`Bạn có chắc chắn muốn xóa bảng giá "${priceLists[id].name}"?`)) {
            delete priceLists[id];
            await savePriceLists();
            renderPriceLists();
        }
    }

    document.getElementById('holiday-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const dateInput = document.getElementById('holiday-date-input');
        const date = dateInput.value;
        if (date && !holidays.includes(date)) {
            holidays.push(date);
            await saveHolidays();
            renderHolidays();
            dateInput.value = '';
        } else {
            alert('Ngày này đã tồn tại hoặc không hợp lệ.');
        }
    });

    window.deleteHoliday = async function(date, buttonElement) {
        if (confirm(`Bạn có chắc muốn xóa ngày lễ ${date}?`)) {
            holidays = holidays.filter(h => h !== date);
            await saveHolidays();
            buttonElement.closest('tr').remove();
        }
    }
    // === END: PRICE LIST & HOLIDAY MANAGEMENT LOGIC ===
    
    // === START: EXPENSE CATEGORIES LOGIC ===
    async function renderExpenseCategoryTable() {
        const categories = await DataService.getExpenseCategories();
        const tableBody = document.getElementById('expense-category-table-body');
        tableBody.innerHTML = '';
        if (!categories || categories.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="3" style="text-align: center;">Chưa có loại chi phí nào.</td></tr>';
            return;
        }
        categories.forEach((cat, index) => {
            const row = `
                <tr>
                    <td>${index + 1}</td>
                    <td>${cat.name}</td>
                    <td class="actions-cell">
                        <button class="btn-edit" data-id="${cat.id}" title="Sửa"><i class="fa-solid fa-pencil-alt"></i></button>
                        <button class="btn-delete" data-id="${cat.id}" title="Xóa"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>
            `;
            tableBody.insertAdjacentHTML('beforeend', row);
        });
    }

    function setupExpenseCategoryModal(mode, category = null) {
        const form = document.getElementById('expense-category-form');
        const modalTitle = document.getElementById('expense-category-modal-title');
        const messageEl = document.getElementById('expense-category-modal-message');
        form.reset();
        messageEl.textContent = '';
        document.getElementById('expense-category-id').value = '';

        if (mode === 'edit' && category) {
            modalTitle.textContent = 'Chỉnh sửa Loại chi phí';
            document.getElementById('expense-category-id').value = category.id;
            document.getElementById('expense-category-name').value = category.name;
        } else {
            modalTitle.textContent = 'Thêm Loại chi phí mới';
        }
        openModal('expense-category-modal');
    }

    document.getElementById('add-expense-category-btn').addEventListener('click', () => {
        setupExpenseCategoryModal('add');
    });

    document.getElementById('close-expense-category-modal-btn').addEventListener('click', () => {
        closeModal('expense-category-modal');
    });

    document.getElementById('expense-category-table-body').addEventListener('click', async (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        const categoryId = btn.dataset.id;
        const categories = await DataService.getExpenseCategories();

        if (btn.classList.contains('btn-edit')) {
            const categoryToEdit = categories.find(cat => cat.id === categoryId);
            if (categoryToEdit) setupExpenseCategoryModal('edit', categoryToEdit);
        } else if (btn.classList.contains('btn-delete')) {
            if (confirm('Bạn có chắc chắn muốn xóa loại chi phí này?')) {
                const updatedCategories = categories.filter(cat => cat.id !== categoryId);
                await DataService.saveExpenseCategories(updatedCategories);
                await renderExpenseCategoryTable();
            }
        }
    });

    document.getElementById('expense-category-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        let categories = await DataService.getExpenseCategories();
        const id = document.getElementById('expense-category-id').value;
        const name = document.getElementById('expense-category-name').value.trim();
        const messageEl = document.getElementById('expense-category-modal-message');

        if (!name) { messageEl.textContent = 'Tên loại chi phí không được để trống.'; return; }

        const isDuplicate = categories.some(cat => cat.name.toLowerCase() === name.toLowerCase() && cat.id !== id);
        if (isDuplicate) { messageEl.textContent = 'Tên loại chi phí này đã tồn tại.'; return; }

        if (id) {
            const categoryIndex = categories.findIndex(cat => cat.id === id);
            if (categoryIndex > -1) categories[categoryIndex].name = name;
        } else {
            categories.push({ id: `ec-${Date.now()}`, name: name });
        }
        await DataService.saveExpenseCategories(categories);
        await renderExpenseCategoryTable();
        closeModal('expense-category-modal');
    });
    // === END: EXPENSE CATEGORIES LOGIC ===
    
    // Tải dữ liệu ban đầu cho tab billing để không bị lỗi khi chuyển tab
    await initBillingData();
});