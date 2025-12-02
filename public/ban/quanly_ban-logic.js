// THAY ĐỔI: Chuyển hàm thành async
async function updateCustomerTier(customer) {
    const storedTiers = await DataService.getMembershipTiers();
    if (!storedTiers) return null;
    const defaultTier = { id: 'default', name: 'Thường', threshold: 0 };
    const allTiers = [defaultTier, ...storedTiers];
    allTiers.sort((a, b) => b.threshold - a.threshold);
    let newTier = defaultTier;
    for (const tier of allTiers) {
        if (customer.totalSpent >= tier.threshold) {
            newTier = tier;
            break;
        }
    }
    if (newTier.id !== customer.membershipTierId) {
        const oldTierName = (allTiers.find(t => t.id === customer.membershipTierId) || defaultTier).name;
        customer.membershipTierId = newTier.id;
        return { newTierName: newTier.name, oldTierName: oldTierName };
    }
    return null;
}

// THAY ĐỔI: Chuyển IIFE thành async
(async function checkPagePermission() {
    const PAGE_FEATURE_ID = 'quanly_ban';
    const userRole = sessionStorage.getItem('userRole');
    if (userRole === 'user') {
        try {
            const permissions = await DataService.getPermissions();
            const hasAccess = permissions[PAGE_FEATURE_ID] && permissions[PAGE_FEATURE_ID].access === true;
            if (!hasAccess) {
                document.body.style.display = 'none';
                alert('Bạn không có quyền truy cập chức năng này.');
                window.location.href = 'index.html';
            }
        } catch (e) {
            console.error("Lỗi khi kiểm tra phân quyền:", e);
            window.location.href = 'index.html';
        }
    }
})();

// THAY ĐỔI: Chuyển toàn bộ DOMContentLoaded thành async
document.addEventListener('DOMContentLoaded', async () => {
    // THAY ĐỔI: Lấy permissions bằng await
    const userRole = sessionStorage.getItem('userRole');
    let userPermissions = {};
    if (userRole === 'user') {
        const permissions = await DataService.getPermissions();
        const tablePermissions = permissions.quanly_ban || {};

        const addNewTableBtn = document.getElementById('add-new-table-btn');
        if (addNewTableBtn && tablePermissions.can_add !== true) {
            addNewTableBtn.style.display = 'none';
        }

        const menuTabBtn = document.querySelector('.tab-btn[data-tab="menu-tab"]');
        if (menuTabBtn && tablePermissions.view_tab_menu !== true) {
            menuTabBtn.style.display = 'none';
        }

        const savedBillsTabBtn = document.querySelector('.tab-btn[data-tab="saved-bills-tab"]');
        if (savedBillsTabBtn && tablePermissions.view_tab_saved_bills !== true) {
            savedBillsTabBtn.style.display = 'none';
        }
    }

    let tables = {};
    let savedBills = [];
    let menuItems = [];
    let menuItemsMap = new Map(); // << TỐI ƯU: Cache thực đơn
    let rawMaterialsMap = new Map(); // << TỐI ƯU: Cache nguyên vật liệu
    let priceLists = {};
    let holidays = [];
    let selectedTableId = null;
    let globalTableTimer = null;
    let selectedZone = 'all';

    // *** TỐI ƯU TỐC ĐỘ: BIẾN MỚI ĐỂ THEO DÕI BÀN ĐANG CHƠI ***
    let activeTableIds = new Set();

    // =================================================================
    // === SỬA LỖI: THAY THẾ storage event BẰNG BroadcastChannel      ===
    // =================================================================
    const dataUpdateChannel = new BroadcastChannel('bida_data_update');
    dataUpdateChannel.onmessage = async (event) => {
        if (event.data && event.data.type === 'data-changed') {
            console.log('Nhận được tín hiệu cập nhật dữ liệu từ tab khác.');
            try {
                // Xóa cache cục bộ để đảm bảo getTables() lấy dữ liệu mới
                DataService.clearCacheByKey('biaOxuTables');
                DataService.clearCacheByKey('savedBills'); // Cần thiết khi có thanh toán
                
                tables = await DataService.getTables() || {};
                
                showMessage('Dữ liệu được tự động làm mới!', 'success');
                await renderTableCards();

                if (selectedTableId && tables[selectedTableId]) {
                    // Nếu bàn đang chọn vẫn tồn tại, cập nhật sidebar
                    await populateSidebar(tables[selectedTableId]);
                } else if (selectedTableId) {
                    // Nếu bàn đang chọn không còn nữa (ví dụ đã bị xóa/thanh toán)
                    selectAndShowBill(null);
                }
            } catch (e) {
                console.error('Lỗi khi làm mới dữ liệu từ broadcast channel:', e);
            }
        }
    };
    // =================================================================
    // === KẾT THÚC SỬA LỖI                                         ===
    // =================================================================


    // Các biến DOM
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    const tableGrid = document.getElementById('table-grid');
    const billSidebar = document.getElementById('bill-sidebar');
    const billHeader = document.getElementById('bill-header');
    const billDetailsContent = document.getElementById('bill-details-content');
     billDetailsContent.addEventListener('click', (event) => {
        const openCustomerModalButton = event.target.closest('.js-open-customer-modal');
        if (openCustomerModalButton) {
            event.preventDefault();
            if (selectedTableId) {
                openCustomerSelectionModal(selectedTableId);
            }
        }
    });
    const menuGrid = document.getElementById('menu-grid');
    const transferModal = document.getElementById('transfer-modal');
    const tableModal = document.getElementById('table-modal');
    const freeTablesList = document.getElementById('free-tables-list');
    const messageBox = document.getElementById('message-box');
    const savedBillsList = document.getElementById('saved-bills-list');
    const adjustmentModal = document.getElementById('adjustment-modal');

    let currentPage = 1;
    const billsPerPage = 10;

    function renderPaginationButtons(totalBills) {
        const totalPages = Math.ceil(totalBills / billsPerPage);
        const paginationContainer = document.getElementById('saved-bills-pagination');
        paginationContainer.innerHTML = '';
        if (totalPages > 1) {
            for (let i = 1; i <= totalPages; i++) {
                const button = document.createElement('button');
                button.textContent = i;
                button.className = 'pagination-btn';
                if (i === currentPage) button.classList.add('active');
                button.addEventListener('click', () => {
                    currentPage = i;
                    renderSavedBills();
                });
                paginationContainer.appendChild(button);
            }
        }
    }

    async function saveDataToDB() {
        await DataService.saveTables(tables);
        await DataService.saveSavedBills(savedBills);
    }

    async function renderZoneTabs() {
        const zones = await DataService.getZones() || [];
        const container = document.getElementById('zone-tabs-container');
        container.innerHTML = '';

        const allBtn = document.createElement('button');
        allBtn.textContent = 'Tất cả';
        allBtn.className = 'btn btn-secondary';
        if (selectedZone === 'all') allBtn.classList.replace('btn-secondary', 'btn-primary');
        allBtn.onclick = async () => {
            selectedZone = 'all';
            await renderZoneTabs();
            await renderTableCards();
        };
        container.appendChild(allBtn);

        zones.forEach(zone => {
            const zoneBtn = document.createElement('button');
            zoneBtn.textContent = zone;
            zoneBtn.className = 'btn btn-secondary';
            if (selectedZone === zone) zoneBtn.classList.replace('btn-secondary', 'btn-primary');
            zoneBtn.onclick = async () => {
                selectedZone = zone;
                await renderZoneTabs();
                await renderTableCards();
            };
            container.appendChild(zoneBtn);
        });

        const manageBtn = document.createElement('button');
        manageBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Quản lý';
        manageBtn.className = 'btn btn-secondary';
        manageBtn.style.borderStyle = 'dashed';
        manageBtn.onclick = openZoneManagementModal;
        container.appendChild(manageBtn);
    }

    window.openZoneManagementModal = async function() {
        document.getElementById('zone-management-modal').style.display = 'flex';
        document.getElementById('zone-form').reset();
        document.getElementById('zone-edit-index-input').value = '';
        await renderExistingZones();
    }
    window.closeZoneManagementModal = function() { document.getElementById('zone-management-modal').style.display = 'none'; }
    async function renderExistingZones() {
        const zones = await DataService.getZones() || [];
        const listContainer = document.getElementById('existing-zones-list');
        listContainer.innerHTML = '';
        if (zones.length === 0) {
            listContainer.innerHTML = '<p style="text-align: center; color: #888;">Chưa có khu vực nào.</p>';
            return;
        }
        zones.forEach((zone, index) => {
            const item = document.createElement('div');
            item.style.cssText = 'display: flex; justify-content: space-between; align-items: center; padding: 10px; border-bottom: 1px solid #eee;';
            item.innerHTML = `
                <span>${zone}</span>
                <div>
                    <button class="btn-link" onclick="editZone(${index})" style="margin-right: 15px; font-size: 14px;">Sửa</button>
                    <button class="btn-link" onclick="deleteZone(${index})" style="color: #d32f2f; font-size: 14px;">Xóa</button>
                </div>`;
            listContainer.appendChild(item);
        });
    }
    window.saveZone = async function() {
        const zoneNameInput = document.getElementById('zone-name-input');
        const editIndexInput = document.getElementById('zone-edit-index-input');
        const newName = zoneNameInput.value.trim();
        const editIndex = editIndexInput.value;
        if (!newName) { showMessage('Tên khu vực không được để trống!', 'error'); return; }
        let zones = await DataService.getZones() || [];
        const isDuplicate = zones.some((zone, index) => zone.toLowerCase() === newName.toLowerCase() && index != editIndex);
        if (isDuplicate) { showMessage('Tên khu vực này đã tồn tại!', 'error'); return; }
        if (editIndex !== '') {
            zones[editIndex] = newName;
            showMessage('Cập nhật khu vực thành công!');
        } else {
            zones.push(newName);
            showMessage('Thêm khu vực mới thành công!');
        }
        await DataService.saveZones(zones);
        zoneNameInput.value = '';
        editIndexInput.value = '';
        zoneNameInput.focus();
        await renderExistingZones();
        await renderZoneTabs();
    }
    window.editZone = async function(index) {
        let zones = await DataService.getZones() || [];
        document.getElementById('zone-name-input').value = zones[index];
        document.getElementById('zone-edit-index-input').value = index;
        document.getElementById('zone-name-input').focus();
    }
    window.deleteZone = async function(index) {
        let zones = await DataService.getZones() || [];
        const zoneToDelete = zones[index];
        if (confirm(`Bạn có chắc chắn muốn xóa khu vực "${zoneToDelete}"?`)) {
            const isZoneInUse = Object.values(tables).some(table => table.zone === zoneToDelete);
            if (isZoneInUse) {
                showMessage(`Không thể xóa khu vực "${zoneToDelete}" vì vẫn còn bàn thuộc khu vực này.`, 'error');
                return;
            }
            zones.splice(index, 1);
            await DataService.saveZones(zones);
            if (selectedZone === zoneToDelete) selectedZone = 'all';
            showMessage(`Đã xóa khu vực "${zoneToDelete}"!`);
            await renderExistingZones();
            await renderZoneTabs();
            await renderTableCards();
        }
    }

    // =======================================================
    // === TỐI ƯU HÓA: TẢI DỮ LIỆU MỘT LẦN KHI KHỞI ĐỘNG ===
    // =======================================================
    async function initializeData() {
        console.log("Bắt đầu khởi tạo dữ liệu...");

        const [
            loadedTables,
            loadedSavedBills,
            loadedMenuItems,
            loadedRawMaterials,
            loadedPriceLists,
            loadedHolidays,
            storedZones
        ] = await Promise.all([
            DataService.getTables(),
            DataService.getSavedBills(),
            DataService.getMenuItems(),
            DataService.getRawMaterials(),
            DataService.getPriceLists(),
            DataService.getHolidays(),
            DataService.getZones()
        ]);

        tables = loadedTables || {};
        for (const tableId in tables) {
            if (tables[tableId] === null || typeof tables[tableId] === 'undefined') {
                console.warn(`Đã xóa dữ liệu null không hợp lệ cho bàn ID: ${tableId}`);
                delete tables[tableId];
            }
        }

        savedBills = loadedSavedBills || [];
        priceLists = loadedPriceLists || {};
        holidays = loadedHolidays || [];
        
        // Cache dữ liệu vào Map để truy cập nhanh O(1)
        menuItems = loadedMenuItems || [];
        menuItemsMap = new Map(menuItems.map(item => [item.id, item]));
        const rawMaterials = loadedRawMaterials || [];
        rawMaterialsMap = new Map(rawMaterials.map(item => [item.id, item]));

        if (userRole === 'user') {
            try {
                userPermissions = await DataService.getPermissions() || {};
                console.log("Đã tải và cache phân quyền người dùng:", userPermissions);
            } catch (e) {
                console.error("Lỗi nghiêm trọng khi tải phân quyền, người dùng có thể không thấy gì:", e);
                userPermissions = {};
            }
        }

        if (!storedZones || storedZones.length === 0) {
            const defaultZones = ['Tầng 1', 'Tầng 2', 'Khu VIP'];
            await DataService.saveZones(defaultZones);
        }

        Object.values(tables).forEach(table => {
            if (table && !table.zone) {
                table.zone = 'Tầng 1';
            }
        });

        console.log("Khởi tạo dữ liệu hoàn tất!");
    }
    
    // =======================================================
    // === CẢI THIỆN: LOGIC TÍNH TOÁN TỒN KHO TẬP TRUNG    ===
    // =======================================================
    function getAvailableStock(itemId) {
        const menuItem = menuItemsMap.get(itemId);
        if (!menuItem) return 0;

        if (menuItem.isComposed) {
            if (!menuItem.recipe || menuItem.recipe.length === 0) return Infinity; // Không có công thức, coi như vô hạn
            let maxCanMake = Infinity;
            for (const recipeItem of menuItem.recipe) {
                const material = rawMaterialsMap.get(recipeItem.rawMaterialId);
                if (!material || (material.quantity || 0) < recipeItem.amount) {
                    return 0; // Hết một nguyên liệu
                }
                maxCanMake = Math.min(maxCanMake, Math.floor(material.quantity / recipeItem.amount));
            }
            return maxCanMake;
        } else {
            return menuItem.quantity || 0;
        }
    }


    function generateInvoiceId(tableName) {
        const prefix = 'HD';
        const tableNumberMatch = tableName.match(/\d+/);
        const tableIdentifier = tableNumberMatch ? tableNumberMatch[0] : 'X';
        const uniquePart = String(Math.floor(Math.random() * 100000000)).padStart(8, '0');
        return `${prefix}-${tableIdentifier}-${uniquePart}`;
    }
    function showMessage(msg, type = 'success') {
        messageBox.textContent = msg;
        messageBox.style.backgroundColor = type === 'error' ? '#f44336' : '#4caf50';
        messageBox.style.display = 'block';
        setTimeout(() => {
            messageBox.style.display = 'none';
        }, 3000);
    }

    function formatCurrency(amount) {
        return new Intl.NumberFormat('vi-VN').format(Math.round(amount));
    }

    async function handleAutoCheckinFromBooking() {
        const params = new URLSearchParams(window.location.search);
        const action = params.get('action');
        const bookingId = params.get('bookingId');
        if (action === 'checkin' && bookingId) {
            let bookings = await DataService.getBookings() || [];
            const bookingIndex = bookings.findIndex(b => b.id === bookingId);
            if (bookingIndex === -1) { showMessage('Không tìm thấy lịch đặt bàn!', 'error'); return; }
            const booking = bookings[bookingIndex];
            const table = tables[booking.tableId];
            if (!table || (table.status !== 'Trống' && table.status !== 'Đã đặt')) {
                showMessage(`Không thể check-in. ${table.name} hiện đang ${table.status}.`, 'error');
                return;
            }
            table.status = 'Đang chơi';
            table.startTime = Date.now();
            table.products = [];
            table.accumulatedCost = 0;
            table.accumulatedTime = 0;
            table.adjustments = [];
            table.customerId = booking.customerId || null;
            bookings[bookingIndex].status = 'Completed';
            await DataService.saveBookings(bookings);
            await saveDataToDB();
            showMessage(`Check-in thành công! Bàn ${table.name} đã bắt đầu tính giờ.`);
            await renderTableCards();
            selectAndShowBill(booking.tableId);
            window.history.replaceState({}, document.title, window.location.pathname);
        }
    }

    function updateQuickDashboard() {
        const totalTables = Object.keys(tables).length;
        let playingTables = 0, emptyTables = 0, reservedTables = 0;

        for (const tableId in tables) {
            switch (tables[tableId].status) {
                case 'Đang chơi': playingTables++; break;
                case 'Trống': emptyTables++; break;
                case 'Đã đặt': reservedTables++; break;
            }
        }
        document.getElementById('db-total-tables').innerText = totalTables;
        document.getElementById('db-playing-tables').innerText = playingTables;
        document.getElementById('db-empty-tables').innerText = emptyTables;
        document.getElementById('db-reserved-tables').innerText = reservedTables;
    }

    // *** TỐI ƯU TỐC ĐỘ: HÀM RENDER ĐÃ ĐƯỢC CẬP NHẬT ***
    async function renderTableCards() {
        tableGrid.innerHTML = '';
        activeTableIds.clear(); // Xóa sạch danh sách cũ mỗi khi render lại
        const fragment = document.createDocumentFragment();
        const sortedTableIds = Object.keys(tables).sort((a,b)=>{const nA=tables[a].name.toUpperCase(),nB=tables[b].name.toUpperCase();const numA=parseInt(nA.match(/\d+/g)),numB=parseInt(nB.match(/\d+/g));if(numA&&numB)return numA-numB;return nA.localeCompare(nB)});
        const bookings = await DataService.getBookings() || [];
        const now = new Date();
        const upcomingBookings = bookings.filter(b => b.status === 'Confirmed' && new Date(b.bookingTime) > now);
        const tablePermissions = userPermissions.quanly_ban || {};
        const userCanEdit = userRole === 'admin' || tablePermissions.can_edit === true;
        const userCanDelete = userRole === 'admin' || tablePermissions.can_delete === true;

        sortedTableIds
            .filter(tableId => selectedZone === 'all' || tables[tableId].zone === selectedZone)
            .forEach(tableId => {
                const table = tables[tableId];

                // TỐI ƯU: Thêm bàn vào danh sách active nếu đang chơi
                if (table.status === 'Đang chơi') {
                    activeTableIds.add(tableId);
                }

                const card = document.createElement('div');
                card.className = `table-card status-${table.status.toLowerCase().replace(/ /g, '-')}`;
                card.dataset.tableId = tableId;
                if (tableId === selectedTableId) card.classList.add('selected');
                const tableBooking = upcomingBookings.find(b => b.tableId === tableId);
                if (table.status === 'Trống' && tableBooking) card.classList.add('status-co-khach-sap-toi');

                let content = '';
                // Mã đã chỉnh sửa
                if (table.status === 'Đang chơi') {
                // Thay đổi nhỏ: Giờ đây getPlayingTime chỉ cần gọi 1 lần khi render, sau đó bộ đếm sẽ tự cập nhật
                content = `<div class="table-number">${table.name}</div><div class="table-info">Giờ vào: ${new Date(table.startTime).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</div><div class="table-time">Thời gian: <span class="time-value" id="time-${tableId}">${getPlayingTime(table.startTime,table.accumulatedTime)}</span></div><div class="table-price" style="font-size:14px;font-weight:500;">(${formatCurrency(getCurrentPricePerHour(table.priceListId))}đ/giờ)</div>`;
                } else {
                    content = `<div class="table-number">${table.name}</div><div class="table-info">Loại: ${priceLists[table.priceListId]?priceLists[table.priceListId].name:'N/A'}</div><div class="table-time">Trạng thái: ${table.status}</div>`;
                    if(table.status==='Trống'&&tableBooking) content+=`<div class="table-info" style="color:var(--warning-color);font-weight:600;margin-top:5px;">Đặt lúc: ${new Date(tableBooking.bookingTime).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</div>`;
                }


                let actions = '<div class="table-card-actions">';
                if (userCanEdit) actions += `<button onclick="openTableModal('${tableId}', event)"><i class="fas fa-pencil-alt"></i></button>`;
                if (userCanDelete) actions += `<button onclick="deleteTable('${tableId}', event)"><i class="fas fa-trash-alt"></i></button>`;
                actions += '</div>';

                card.innerHTML = content + actions;
                card.addEventListener('click', () => { (selectedTableId === tableId) ? selectAndShowBill(null) : selectAndShowBill(tableId); });
                fragment.appendChild(card);
            });
        tableGrid.appendChild(fragment);
        updateQuickDashboard();
    }
    
    function getPlayingTime(startTime, accumulatedTime = 0) {
        if (!startTime) return '00:00:00';
        const elapsedMilliseconds = (Date.now() - startTime) + accumulatedTime;
        const totalSeconds = Math.floor(elapsedMilliseconds / 1000);
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    function getCurrentPricePerHour(priceListId) {
        const priceList = priceLists[priceListId];
        if (!priceList) return 0;

        const now = new Date();
        const dayOfWeek = now.getDay();
        const currentDate = now.toISOString().split('T')[0];
        const currentTime = now.toTimeString().split(' ')[0].substring(0, 5);

        let currentPrice = priceList.basePrice;
        if (priceList.timeSlots) {
            for (const slot of priceList.timeSlots) {
                if (currentTime >= slot.from && currentTime < slot.to) {
                    currentPrice = slot.price;
                    break;
                }
            }
        }
        if (holidays.includes(currentDate)) {
            currentPrice *= (priceList.holidayMultiplier || 1.0);
        } else if (dayOfWeek === 0 || dayOfWeek === 6) {
            currentPrice *= (priceList.weekendMultiplier || 1.0);
        }
        return currentPrice;
    }
    function calculateBill(table) {
        const playingCostRaw = (() => {
            const accumulatedCost = table.accumulatedCost || 0;
            // START: SỬA LỖI - Thay `startTime` thành `table.startTime`
            const currentPlayingTime = table.startTime ? Date.now() - table.startTime : 0;
            // END: SỬA LỖI
            const pricePerHour = getCurrentPricePerHour(table.priceListId);
            const pricePerMillisecond = pricePerHour / (3600 * 1000);
            const currentPlayingCost = currentPlayingTime * pricePerMillisecond;
            return accumulatedCost + currentPlayingCost;
        })();
        const productsCost = (table.products || []).reduce((sum, product) => sum + product.price * product.quantity, 0);
        const adjustments = table.adjustments || [];
        let adjustmentDetails = [];
        let finalPlayingCost = playingCostRaw;

        adjustments.filter(adj => adj.applyTo === 'playingCost').forEach(adj => {
            let calculatedAmount = (adj.method === 'fixed') ? adj.value : (playingCostRaw * (adj.value / 100));
            if (adj.type === 'discount') {
                finalPlayingCost -= calculatedAmount;
                calculatedAmount = -calculatedAmount;
            } else {
                finalPlayingCost += calculatedAmount;
            }
            adjustmentDetails.push({ ...adj, calculatedAmount });
        });

        const subtotal = finalPlayingCost + productsCost;
        let finalTotal = subtotal;

        adjustments.filter(adj => adj.applyTo === 'total').forEach(adj => {
            let calculatedAmount = (adj.method === 'fixed') ? adj.value : (subtotal * (adj.value / 100));
            if (adj.type === 'discount') {
                finalTotal -= calculatedAmount;
                calculatedAmount = -calculatedAmount;
            } else {
                finalTotal += calculatedAmount;
            }
            adjustmentDetails.push({ ...adj, calculatedAmount });
        });

        const adjustmentsTotal = adjustmentDetails.reduce((sum, adj) => sum + adj.calculatedAmount, 0);
        return {
            playingCost: playingCostRaw,
            productsCost,
            total: finalTotal,
            pricePerHour: getCurrentPricePerHour(table.priceListId),
            adjustmentsTotal,
            adjustmentDetails
        };
    }
    
    // *** TỐI ƯU TỐC ĐỘ: BỘ ĐẾM GIỜ MỚI, CHỈ CẬP NHẬT BÀN ACTIVE ***
    function updateActiveTableTimes() {
        if (activeTableIds.size === 0) return; // Không làm gì nếu không có bàn nào đang chơi

        activeTableIds.forEach(tableId => {
            const table = tables[tableId];
            if (table && table.status === 'Đang chơi') {
                const timeValueElement = document.querySelector(`#time-${tableId}`);
                if (timeValueElement) {
                    timeValueElement.textContent = getPlayingTime(table.startTime, table.accumulatedTime);
                }
            } else {
                // Nếu bàn không còn "Đang chơi" nữa, hãy xóa nó khỏi danh sách active
                activeTableIds.delete(tableId);
            }
        });
    }

    // *** TỐI ƯU TỐC ĐỘ: HÀM MỚI ĐỂ CẬP NHẬT HÓA ĐƠN RIÊNG ***
    function updateSidebarBill(tableId) {
        const table = tables[tableId];
        if (!table) return;

        const bill = calculateBill(table);
        const playingCostEl = document.getElementById('playing-cost');
        const summaryPlayingCostEl = document.getElementById('summary-playing-cost');
        const summaryTotalEl = document.getElementById('summary-total');
        const summaryProductsCostEl = document.getElementById('summary-products-cost');

        if (playingCostEl) playingCostEl.textContent = formatCurrency(bill.playingCost);
        if (summaryPlayingCostEl) summaryPlayingCostEl.textContent = `${formatCurrency(bill.playingCost)}đ`;
        if(summaryProductsCostEl) summaryProductsCostEl.textContent = `${formatCurrency(bill.productsCost)}đ`;
        if (summaryTotalEl) summaryTotalEl.textContent = `${formatCurrency(bill.total)}đ`;

        renderAdjustments(table, bill);
    }

    // *** TỐI ƯU TỐC ĐỘ: HÀM KHỞI ĐỘNG TIMER ĐÃ ĐƯỢC TỐI ƯU ***
    function startGlobalTimer() {
        if (globalTableTimer) clearInterval(globalTableTimer);
        
        // Cập nhật thời gian hiển thị mỗi giây (nhẹ)
        globalTableTimer = setInterval(updateActiveTableTimes, 1000);
        
        // Cập nhật tính toán hóa đơn (nặng hơn) mỗi 5 giây và chỉ cho bàn đang chọn
        setInterval(() => {
            if (selectedTableId && tables[selectedTableId]?.status === 'Đang chơi') {
                updateSidebarBill(selectedTableId);
            }
        }, 5000); 
    }

    async function renderMenu() {
        menuGrid.innerHTML = '';
        if (menuItems.length === 0) {
            menuGrid.innerHTML = '<p style="text-align: center; color: #666;">Thực đơn đang trống. Vui lòng thêm mặt hàng ở trang Quản lý Kho.</p>';
        } else {
            menuItems.forEach(item => {
                const menuItem = document.createElement('div');
                menuItem.className = 'menu-item';

                const canSellQty = getAvailableStock(item.id);
                if (canSellQty <= 0) {
                    menuItem.classList.add('out-of-stock');
                }
                
                menuItem.dataset.id = item.id;
                menuItem.innerHTML = `
                    <img src="${item.image || 'https://placehold.co/60x60/cccccc/ffffff?text=No+Img'}" alt="${item.name}">
                    <span class="item-name">${item.name}</span>
                    <span class="item-price">${formatCurrency(item.price)}đ</span>
                `;

                menuItem.addEventListener('click', async () => {
                    if (!selectedTableId || !tables[selectedTableId] || tables[selectedTableId].status !== 'Đang chơi') {
                        showMessage('Vui lòng chọn một bàn đang chơi để thêm món!', 'error');
                        return;
                    }
                    if (canSellQty > 0) {
                        await addProductToTable(selectedTableId, item);
                    } else {
                        showMessage('Mặt hàng này đã hết!', 'error');
                    }
                });
                menuGrid.appendChild(menuItem);
            });
        }
    }

    function renderSavedBills() {
        const searchInput = document.getElementById('bill-search-input');
        const sortSelect = document.getElementById('bill-sort-select');
        const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';
        const sortMethod = sortSelect ? sortSelect.value : 'newest';

        let filteredBills = [...savedBills];

        if (searchTerm) {
            filteredBills = filteredBills.filter(bill =>
                (bill.id && bill.id.toLowerCase().includes(searchTerm)) ||
                (bill.tableName && bill.tableName.toLowerCase().includes(searchTerm))
            );
        }

        switch (sortMethod) {
            case 'oldest': filteredBills.sort((a, b) => a.endTime - b.endTime); break;
            case 'total-desc': filteredBills.sort((a, b) => b.totalAmount - a.totalAmount); break;
            case 'total-asc': filteredBills.sort((a, b) => a.totalAmount - b.totalAmount); break;
            default: filteredBills.sort((a, b) => b.endTime - a.endTime); break;
        }

        savedBillsList.innerHTML = '';
        const startIndex = (currentPage - 1) * billsPerPage;
        const endIndex = startIndex + billsPerPage;
        const billsToShow = filteredBills.slice(startIndex, endIndex);

        if (billsToShow.length === 0) {
            savedBillsList.innerHTML = '<li>Không tìm thấy hóa đơn nào phù hợp.</li>';
        } else {
            billsToShow.forEach(bill => {
                const li = document.createElement('li');
                li.innerHTML = `<a href="../chitiet/chitiet_hoadon.html?id=${bill.id}"><b>${bill.id || 'N/A'}</b></a> - Bàn ${bill.tableName} - Tổng: <b>${formatCurrency(bill.totalAmount)}đ</b> - ${new Date(bill.endTime).toLocaleString('vi-VN')}`;
                savedBillsList.appendChild(li);
            });
        }
        renderPaginationButtons(filteredBills.length);
    }

    async function populateSidebar(table) {
        if (!table) return;
        billHeader.innerHTML = `<h3>${table.name}</h3><span>${table.status}</span>`;
        let contentHTML = '<hr style="margin-top: 0; margin-bottom: 15px;">';
        if (table.status === 'Trống' || table.status === 'Đã đặt') {
            contentHTML += `<p>Bàn này đang ${table.status.toLowerCase()}.</p><div class="bill-actions"><button class="btn btn-primary" onclick="startTable('${selectedTableId}')">Bắt đầu tính giờ</button></div>`;
            billDetailsContent.innerHTML = contentHTML;
        } else {
            let customerDisplayHTML = '';
            if (table.customerId) {
                const customers = await DataService.getCustomers();
                const customer = customers.find(c => c.id === table.customerId);
                if (customer) customerDisplayHTML = `<div class="customer-info-area"><p><i class="fa-solid fa-user"></i> Khách hàng: <span class="name">${customer.name}</span></p><button class="btn-link js-open-customer-modal">Thay đổi</button></div>`;
            } else {
                customerDisplayHTML = `<div class="customer-info-area"><p>Chưa chọn khách hàng</p><button class="btn-link js-open-customer-modal">Chọn</button></div>`;
            }
            const bill = calculateBill(table);
            const productsList = (table.products || []).length > 0 ? table.products.map(p => `<div class="bill-item"><span class="item-name">${p.name}</span><div class="item-qty"><input type="number" min="1" value="${p.quantity}" data-item-id="${p.id}" onchange="updateBillItemQuantity('${selectedTableId}', '${p.id}', this.value)"></div><span class="item-total">${formatCurrency(p.price*p.quantity)}</span><button class="delete-btn" onclick="removeBillItem('${selectedTableId}', '${p.id}')"><i class="fa-solid fa-trash-can"></i></button></div>`).join('') : '<p>Chưa có món nào được gọi.</p>';
            contentHTML += `${customerDisplayHTML} <div style="display: flex; flex-direction: column;"><h4>Tiền giờ (${formatCurrency(bill.pricePerHour)}đ/giờ)</h4><div class="bill-item-list" style="max-height:100px;"><div class="bill-item"><span class="item-name">Tiền giờ</span><span></span><span class="item-total" id="playing-cost">${formatCurrency(bill.playingCost)}</span><button class="delete-btn" style="visibility:hidden;"><i class="fa-solid fa-trash-can"></i></button></div></div><hr><h4>Thực đơn đã gọi</h4><div class="bill-item-list">${productsList}</div><hr><h4>Giảm trừ / Phụ thu</h4><div id="adjustments-list" style="max-height:80px;overflow-y:auto;margin-bottom:10px;"></div><button class="btn btn-secondary" style="width:100%;padding:8px;" onclick="openAdjustmentModal()"><i class="fa-solid fa-tags"></i> Thêm Giảm Trừ / Phụ Thu</button></div><div class="bill-summary"><p><span>Tiền giờ:</span> <span id="summary-playing-cost">${formatCurrency(bill.playingCost)}đ</span></p><p><span>Tiền đồ ăn, uống:</span> <span id="summary-products-cost">${formatCurrency(bill.productsCost)}đ</span></p>${bill.adjustmentsTotal!==0?`<p><span>Giảm trừ/Phụ thu:</span> <span style="font-weight:600;color:${bill.adjustmentsTotal<0?'#d32f2f':'#388e3c'};">${formatCurrency(bill.adjustmentsTotal)}đ</span></p>`:''}<p class="total"><span>Tổng cộng:</span> <span id="summary-total">${formatCurrency(bill.total)}đ</span></p></div><div class="bill-actions has-print"><button class="btn btn-secondary" onclick="openTransferModal('${selectedTableId}')"><i class="fa-solid fa-arrows-left-right"></i> Chuyển bàn</button><button class="btn btn-secondary" onclick="printTemporaryBill('${selectedTableId}')"><i class="fa-solid fa-print"></i> In hóa đơn</button><button class="btn btn-primary" onclick="handlePayment('${selectedTableId}')"><i class="fa-solid fa-money-bill-wave"></i> Thanh toán</button></div>`;
            billDetailsContent.innerHTML = contentHTML;
            renderAdjustments(table, bill);
        }
    }

    // HÀM MỚI ĐÃ SỬA LỖI
    async function selectAndShowBill(tableId) {
        const mainContent = document.querySelector('.main-content');

        // Kịch bản 1: Đóng hóa đơn
        // (Khi bấm vào bàn đang được chọn, hoặc khi có lệnh đóng)
        if (tableId === null || selectedTableId === tableId) {
            mainContent.classList.remove('sidebar-active');
            selectedTableId = null;
            await renderTableCards(); // Tải lại để bỏ highlight
            
            // Xóa nội dung ngay lập tức, không cần chờ
            billHeader.innerHTML = `<h3>Vui lòng chọn bàn</h3>`;
            billDetailsContent.innerHTML = '';
            return;
        }

        // Kịch bản 2: Mở hóa đơn mới hoặc chuyển hóa đơn
        if (tables[tableId]) {
            selectedTableId = tableId;
            await renderTableCards(); // Tải lại để highlight bàn mới
            await populateSidebar(tables[tableId]);
            mainContent.classList.add('sidebar-active');
        }
    }

    // THAY THẾ TOÀN BỘ NỘI DUNG CỦA HÀM `startTable` BẰNG ĐOẠN SAU:
    window.startTable = async function(tableId) {
        const table = tables[tableId];
        if (table && (table.status === 'Trống' || table.status === 'Đã đặt')) {
            try {
                // Lấy customerId từ booking nếu có
                let bookings = await DataService.getBookings() || [];
                const relevantBookingIndex = bookings.findIndex(b => b.tableId === tableId && b.status === 'Confirmed');
                let customerIdFromBooking = null;
                if (relevantBookingIndex > -1) {
                    customerIdFromBooking = bookings[relevantBookingIndex].customerId || null;
                }

                // GỌI API CHUYÊN DỤNG
                const updatedTableData = await DataService.startTable(tableId, customerIdFromBooking);
                
                // Cập nhật dữ liệu tables phía client với dữ liệu trả về từ server
                tables[tableId] = updatedTableData.table;
                
                // Cập nhật trạng thái booking nếu có
                if (relevantBookingIndex > -1) {
                    bookings[relevantBookingIndex].status = 'Completed';
                    await DataService.saveBookings(bookings);
                }

                showMessage(updatedTableData.message, 'success');
                await renderTableCards();
                await populateSidebar(tables[tableId]);

            } catch (error) {
                console.error("Lỗi khi bắt đầu bàn:", error);
                showMessage(error.message, 'error');
                // Tải lại dữ liệu bàn để đảm bảo đồng bộ nếu có lỗi
                tables = await DataService.getTables();
                await renderTableCards();
            }
        }
    }
    
    // TỐI ƯU HÓA: Sử dụng cache và hàm getAvailableStock
    // THAY THẾ TOÀN BỘ NỘI DUNG CỦA HÀM `addProductToTable` BẰNG ĐOẠN SAU:
    window.addProductToTable = async function(tableId, item) {
        const table = tables[tableId];
        if (!table || table.status !== 'Đang chơi') {
            showMessage('Vui lòng chọn một bàn đang chơi để thêm món!', 'error');
            return;
        }

        try {
            // GỌI API CHUYÊN DỤNG
            const updatedTableData = await DataService.addItemToTable(tableId, item);
            
            // Cập nhật dữ liệu tables phía client
            tables[tableId] = updatedTableData.table;

            showMessage(updatedTableData.message, 'success');
            await populateSidebar(tables[tableId]);
            await renderTableCards(); // Cập nhật lại thẻ bàn nếu cần

        } catch (error) {
            console.error("Lỗi khi thêm món:", error);
            showMessage(error.message, 'error');
            // Tải lại menu để cập nhật đúng trạng thái tồn kho nếu có lỗi
            await renderMenu(); 
        }
    }
    
window.updateBillItemQuantity = async function(tableId, itemId, quantity) {
    const table = tables[tableId];
    if (!table) return;

    const productInBill = table.products.find(p => String(p.id) === String(itemId));
    if (!productInBill) return;

    let newQuantity = parseInt(quantity);
    if (isNaN(newQuantity) || newQuantity <= 0) {
        table.products = table.products.filter(p => String(p.id) !== String(itemId));
    } else {
        const maxQuantity = getAvailableStock(itemId);
        if (newQuantity > maxQuantity) {
            const inventoryItem = menuItemsMap.get(itemId);
            showMessage(`Số lượng tồn kho của "${inventoryItem.name}" chỉ còn ${maxQuantity}.`, 'error');
            productInBill.quantity = maxQuantity; 
        } else {
            productInBill.quantity = newQuantity;
        }
    }
    
    try {
        // GỌI API CHUYÊN DỤNG THAY VÌ saveDataToDB()
        const updatedTableData = await DataService.updateTableProducts(tableId, table.products);
        tables[tableId] = updatedTableData.table; // Cập nhật lại dữ liệu client
        await populateSidebar(tables[tableId]);
    } catch (error) {
        showMessage(`Lỗi cập nhật: ${error.message}`, 'error');
        // Tải lại dữ liệu để đồng bộ
        tables = await DataService.getTables();
        await renderTableCards();
    }
}

// THAY THẾ HÀM CŨ BẰNG HÀM NÀY
window.removeBillItem = async function(tableId, itemId) {
    const table = tables[tableId];
    if (!table) return;

    table.products = table.products.filter(p => String(p.id) !== String(itemId));

    try {
        // GỌI API CHUYÊN DỤNG THAY VÌ saveDataToDB()
        const updatedTableData = await DataService.updateTableProducts(tableId, table.products);
        tables[tableId] = updatedTableData.table; // Cập nhật lại dữ liệu client
        await populateSidebar(tables[tableId]);
        showMessage('Đã xóa món khỏi hóa đơn!');
    } catch (error) {
        showMessage(`Lỗi khi xóa món: ${error.message}`, 'error');
        // Tải lại dữ liệu để đồng bộ
        tables = await DataService.getTables();
        await renderTableCards();
    }
}
    
    // START: Thay thế hàm handlePayment
    window.handlePayment = async function(tableId) {
        const table = tables[tableId];
        if (!table || table.status !== 'Đang chơi') {
            showMessage('Bàn không ở trạng thái "Đang chơi"!', 'error');
            return;
        }

        const bill = calculateBill(table);
        const modal = document.getElementById('payment-modal');
        const modalBody = document.getElementById('payment-modal-body');

        modalBody.innerHTML = `
            <p style="margin-bottom: 5px;"><strong>Bàn:</strong> ${table.name}</p>
            <p><strong>Tổng tiền cần thanh toán:</strong></p>
            <h3 style="text-align: center; color: var(--primary-color); font-size: 2em; margin: 10px 0;">${formatCurrency(bill.total)}đ</h3>
        `;

        document.getElementById('payment-form').dataset.tableId = tableId;
        document.getElementById('payment-method-select').value = '';
        modal.style.display = 'flex';
    }
    // END: Thay thế hàm handlePayment
    
    // START: Thay thế hàm addTransactionToLedger
    async function addTransactionToLedger(invoiceDetails) {
        let transactions = await DataService.getTransactions();
        const newReceipt = {
            id: invoiceDetails.id,
            type: 'income',
            source: invoiceDetails.source, // Thêm trường nguồn tiền
            description: invoiceDetails.description,
            amount: invoiceDetails.amount,
            date: new Date().toISOString(),
            category: null // Phiếu thu từ hóa đơn không có danh mục chi phí
        };
        transactions.unshift(newReceipt);
        await DataService.saveTransactions(transactions);
    }
    // END: Thay thế hàm addTransactionToLedger
    
    // =======================================================
    // === TÁI CẤU TRÚC: HÀM TẠO HTML HÓA ĐƠN TẬP TRUNG   ===
    // =======================================================
    async function generateBillHTML(billData, isTemporary = false) {
        const settings = await loadInvoiceSettings();
        const paymentSettings = await DataService.getPaymentSettings();
        const cashierName = sessionStorage.getItem('loggedInUser') || 'N/A';
        
        let logoHTML = (settings.showLogo && settings.logoDataUrl) ? `<div style="text-align: center; margin-bottom: 10px;"><img src="${settings.logoDataUrl}" alt="Logo" style="max-width: 150px; max-height: 80px; object-fit: contain;"></div>` : '';
        let storeInfoHTML = '';
        if (settings.showStoreName) storeInfoHTML += `<h2>${settings.storeName}</h2>`;
        if (settings.showAddress && settings.address) storeInfoHTML += `<div style="text-align: center; font-size: 12px;">${settings.address}</div>`;
        if (settings.showPhone && settings.phone) storeInfoHTML += `<div style="text-align: center; font-size: 12px;">ĐT: ${settings.phone}</div>`;
        if (settings.showTaxCode && settings.taxCode) storeInfoHTML += `<div style="text-align: center; font-size: 12px;">MST: ${settings.taxCode}</div>`;

        const products = billData.products || [];
        const productsList = products.map(p => `<tr><td>${p.name}</td><td>${p.quantity}</td><td style="text-align: right;">${formatCurrency(p.price)}</td><td style="text-align: right;">${formatCurrency(p.price * p.quantity)}</td></tr>`).join('');
        const adjustmentsList = (billData.adjustmentDetails || []).map(adj => `<div class="info-row"><span>${adj.description} ${adj.method === 'percentage' ? `(${adj.value}%)` : ''}</span><span>${formatCurrency(adj.calculatedAmount)}đ</span></div>`).join('');
        
        const title = isTemporary ? 'HÓA ĐƠN TẠM TÍNH' : settings.mainTitle;
        const totalLabel = isTemporary ? 'TẠM TÍNH' : 'TỔNG CỘNG';
        const totalAmount = isTemporary ? billData.total : billData.totalAmount;

        let qrCodeHTML = '';
        // START: THAY ĐỔI
        if (settings.showQRCode && !isTemporary && billData.paymentMethod === 'Ngân hàng' && paymentSettings && paymentSettings.bankId) {
        // END: THAY ĐỔI
            const amount = Math.round(totalAmount);
            const addInfo = `Thanh toan HD ${billData.id} cho ${settings.storeName}`;
            const qrUrl = `https://img.vietqr.io/image/${paymentSettings.bankId}-${paymentSettings.accountNumber}-compact.png?amount=${amount}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(paymentSettings.accountName)}`;
            qrCodeHTML = `
                <div style="text-align: center; margin-top: 15px;">
                    <p style="font-weight: bold; margin-bottom: 5px;">Quét mã để thanh toán</p>
                    <img src="${qrUrl}" alt="QR Code Thanh toán" style="width: 220px; height: auto;">
                    <p style="font-size: 12px; margin-top: 5px;">Ngân hàng: <strong>${paymentSettings.bankId}</strong><br>
                    Chủ TK: <strong>${paymentSettings.accountName}</strong></p>
                </div>
            `;
        }


        let timeInfoHTML;
        if (isTemporary) {
            timeInfoHTML = `<div class="info-row"><span>Thời gian chơi:</span><span>${getPlayingTime(billData.startTime, billData.accumulatedTime)}</span></div>`;
        } else {
            timeInfoHTML = `
                <div class="info-row"><span>Giờ vào:</span><span>${new Date(billData.startTime).toLocaleString('vi-VN')}</span></div>
                <div class="info-row"><span>Giờ ra:</span><span>${new Date(billData.endTime).toLocaleString('vi-VN')}</span></div>
            `;
        }
        
        return `
            <html><head><title>${title} - ${billData.tableName}</title><style>
                body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; font-size: 14px; color: #000; }
                .bill-print-container { width: 300px; margin: 0 auto; padding: 10px; } h2, h3 { text-align: center; margin: 5px 0; }
                h2 { font-size: 1.2em; } h3 { font-size: 1.1em; } .divider { border-top: 1px dashed #000; margin: 10px 0; }
                .info-row { display: flex; justify-content: space-between; margin-bottom: 5px; font-size: 13px;}
                table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 13px; }
                th, td { text-align: left; padding: 4px 0; border-bottom: 1px dotted #555; } th { font-weight: 600; }
                .summary-row { font-weight: 600; } .total-row { font-weight: 700; font-size: 16px; margin-top: 10px; }
                .thank-you { text-align: center; margin-top: 20px; white-space: pre-wrap; font-style: italic; font-size: 13px; }
            </style></head><body><div class="bill-print-container">
                ${logoHTML}${storeInfoHTML}<h3>${title}</h3><div class="divider"></div>
                ${!isTemporary ? `<div class="info-row"><span>Mã HĐ:</span><span>${billData.id}</span></div>` : ''}
                <div class="info-row"><span>Bàn:</span><span>${billData.tableName}</span></div>
                ${settings.showCashier ? `<div class="info-row"><span>Thu ngân:</span><span>${cashierName}</span></div>` : ''}
                ${timeInfoHTML}
                <div class="divider"></div>
                <table><thead><tr><th>Món</th><th>SL</th><th style="text-align: right;">Đ.Giá</th><th style="text-align: right;">T.Tiền</th></tr></thead><tbody>
                    <tr><td>Tiền giờ</td><td>-</td><td style="text-align: right;">-</td><td style="text-align: right;">${formatCurrency(billData.playingCost)}</td></tr>
                    ${productsList}
                </tbody></table><div class="divider"></div>
                <div class="info-row summary-row"><span>Tổng tiền giờ:</span><span>${formatCurrency(billData.playingCost)}đ</span></div>
                <div class="info-row summary-row"><span>Tổng tiền dịch vụ:</span><span>${formatCurrency(billData.productsCost)}đ</span></div>
                ${adjustmentsList}
                <div class="info-row total-row"><span>${totalLabel}:</span><span>${formatCurrency(totalAmount)}đ</span></div>
                ${qrCodeHTML}
                <div class="thank-you">${settings.footerText.replace(/\n/g, '<br>')}</div>
            </div></body></html>`;
    }

    window.printBill = async function(bill) {
        const billHtml = await generateBillHTML(bill, false);
        const printFrame = document.getElementById('print-frame');
        const printDocument = printFrame.contentWindow.document;
        printDocument.open();
        printDocument.write(billHtml);
        printDocument.close();

        return new Promise(resolve => {
            setTimeout(() => {
                printFrame.contentWindow.focus();
                printFrame.contentWindow.print();
                resolve();
            }, 250);
        });
    };

    window.printTemporaryBill = async function(tableId) {
        const table = tables[tableId];
        if (!table || table.status !== 'Đang chơi') {
            showMessage('Không thể in hóa đơn cho bàn trống!', 'error');
            return;
        }
        const bill = calculateBill(table);
        const tempBillData = { 
            ...bill, 
            tableName: table.name, 
            startTime: table.startTime, 
            accumulatedTime: table.accumulatedTime,
            products: table.products
        };

        const billHtml = await generateBillHTML(tempBillData, true);
        const printWindow = window.open('', '_blank');
        printWindow.document.write(billHtml);
        printWindow.document.close();
        setTimeout(() => {
            printWindow.focus();
            printWindow.print();
        }, 250);
    };


    window.openTransferModal = function(tableId) {
        const table = tables[tableId];
        if (!table || table.status !== 'Đang chơi') {
            showMessage('Chỉ có thể chuyển bàn đang chơi!', 'error');
            return;
        }
        document.getElementById('current-table-transfer').textContent = table.name;
        freeTablesList.innerHTML = '';
        const freeTables = Object.keys(tables).filter(id => tables[id].status === 'Trống' && id !== tableId);

        if (freeTables.length > 0) {
            freeTables.forEach(id => {
                const tableCard = document.createElement('div');
                tableCard.className = 'table-card status-trống';
                tableCard.textContent = tables[id].name;
                tableCard.onclick = () => transferTable(tableId, id);
                freeTablesList.appendChild(tableCard);
            });
        } else {
            freeTablesList.innerHTML = '<p style="grid-column: 1 / -1; text-align: center; color: #666;">Hiện không có bàn trống nào.</p>';
        }
        transferModal.style.display = 'flex';
    }

    // Dán đoạn code này để thay thế cho hàm transferTable cũ
window.transferTable = async function(fromTableId, toTableId) {
    const fromTable = tables[fromTableId];
    if (!fromTable) {
        showMessage('Bàn chuyển đi không tồn tại.', 'error');
        return;
    }

    // Tính toán các thông tin cần thiết để gửi lên server
    const finalBillOfFromTable = calculateBill(fromTable);
    const billDetails = {
        timeToCarryOver: (Date.now() - fromTable.startTime) + (fromTable.accumulatedTime || 0),
        costToCarryOver: finalBillOfFromTable.playingCost
    };

    try {
        // Gọi API chuyên dụng, an toàn cho user
        const result = await DataService.transferTable(fromTableId, toTableId, billDetails);

        // Server sẽ trả về toàn bộ dữ liệu bàn đã được cập nhật
        tables = result.tables;

        transferModal.style.display = 'none';
        showMessage(result.message, 'success');
        
        // Render lại giao diện với dữ liệu mới nhất từ server
        await renderTableCards();
        selectAndShowBill(toTableId); // Tự động chọn bàn vừa chuyển đến

    } catch (error) {
        console.error('Lỗi khi chuyển bàn:', error);
        showMessage(error.message, 'error');
        // Nếu có lỗi, tải lại dữ liệu từ server để đảm bảo tính nhất quán
        tables = await DataService.getTables();
        await renderTableCards();
    }
}
    
    window.openTableModal = async function(tableId = null, event) {
        if (event) event.stopPropagation();

        const tablePermissions = userPermissions.quanly_ban || {};
        const canProceed = userRole === 'admin' || (tableId ? tablePermissions.can_edit : tablePermissions.can_add);

        if (!canProceed) {
            showMessage('Bạn không có quyền thực hiện chức năng này!', 'error');
            return;
        }

        const priceListSelect = document.getElementById('table-price-list-select');
        priceListSelect.innerHTML = '';

        if (!priceLists || Object.keys(priceLists).length === 0) {
            priceListSelect.innerHTML = '<option value="">--Không tìm thấy Bảng giá--</option>';
            showMessage('Vui lòng tạo ít nhất một Bảng giá trong Cài đặt trước!', 'error');
        } else {
            for (const id in priceLists) {
                const option = document.createElement('option');
                option.value = id;
                option.textContent = priceLists[id].name;
                priceListSelect.appendChild(option);
            }
        }

        const zoneSelect = document.getElementById('table-zone-select');
        const zones = await DataService.getZones() || [];
        zoneSelect.innerHTML = '';
        zones.forEach(zone => {
            const option = document.createElement('option');
            option.value = zone;
            option.textContent = zone;
            zoneSelect.appendChild(option);
        });

        const modalTitle = document.getElementById('table-modal-title');
        const form = document.getElementById('table-form');
        const tableIdInput = document.getElementById('table-id-input');

        if (tableId) {
            const table = tables[tableId];
            if (table.status !== 'Trống') {
                showMessage('Chỉ có thể sửa bàn đang ở trạng thái "Trống"!', 'error');
                return;
            }
            modalTitle.textContent = 'Chỉnh sửa Bàn';
            tableIdInput.value = tableId;
            document.getElementById('table-name-input').value = table.name;
            priceListSelect.value = table.priceListId;
            zoneSelect.value = table.zone || zones[0];
        } else {
            form.reset();
            modalTitle.textContent = 'Thêm Bàn Mới';
            tableIdInput.value = '';
        }
        tableModal.style.display = 'flex';
    }
    
    window.saveTableData = async function() {
        const tableId = document.getElementById('table-id-input').value;
        const name = document.getElementById('table-name-input').value.trim();
        const priceListId = document.getElementById('table-price-list-select').value;
        const zone = document.getElementById('table-zone-select').value;
        if (!name || !priceListId || !zone) { showMessage('Vui lòng điền đầy đủ thông tin!', 'error'); return; }
        if (tableId) {
            tables[tableId].name = name;
            tables[tableId].priceListId = priceListId;
            tables[tableId].zone = zone;
            showMessage('Cập nhật thông tin bàn thành công!');
        } else {
            const newId = `ban-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`;
            tables[newId] = { name: name, status: 'Trống', zone: zone, startTime: null, products: [], priceListId: priceListId, accumulatedCost: 0, accumulatedTime: 0, adjustments: [] };
            showMessage('Thêm bàn mới thành công!');
        }
        await saveDataToDB();
        await renderTableCards();
        closeTableModal();
    }
    
    window.deleteTable = async function(tableId, event) {
        if(event) event.stopPropagation();
        const tablePermissions = userPermissions.quanly_ban || {};
        if (userRole !== 'admin' && tablePermissions.can_delete !== true) { showMessage('Bạn không có quyền thực hiện chức năng này!', 'error'); return; }
        const table = tables[tableId];
        if (table.status !== 'Trống') { showMessage('Chỉ có thể xóa bàn đang ở trạng thái "Trống"!', 'error'); return; }
        if (confirm(`Bạn có chắc chắn muốn xóa "${table.name}" không?`)) {
            delete tables[tableId];
            await saveDataToDB();
            showMessage(`Đã xóa "${table.name}" thành công!`);
            if (selectedTableId === tableId) selectAndShowBill(null);
            await renderTableCards();
        }
    }

    document.getElementById('table-form').addEventListener('submit', async (e) => { e.preventDefault(); await saveTableData(); });
    document.getElementById('adjustment-form-modal').addEventListener('submit', async (e) => { e.preventDefault(); await saveAdjustment(); });
    document.getElementById('zone-form').addEventListener('submit', async (e) => { e.preventDefault(); await saveZone(); });
    document.getElementById('add-new-table-btn').addEventListener('click', () => openTableModal());
    window.closeTableModal = function() { tableModal.style.display = 'none'; };
    document.querySelectorAll('.modal-close, #cancel-table-modal-btn, #cancel-adjustment-modal-btn, #close-zone-modal-btn').forEach(el => el.addEventListener('click', () => { el.closest('.modal').style.display = 'none'; }));
    window.openAdjustmentModal = function() { if(!selectedTableId){showMessage('Vui lòng chọn bàn!','error');return} document.getElementById('adjustment-form-modal').reset(); document.getElementById('adj-value-input').value='';adjustmentModal.style.display='flex'; }
    // THAY THẾ TOÀN BỘ HÀM CŨ BẰNG HÀM NÀY
window.saveAdjustment = async function() {
    const table = tables[selectedTableId];
    if (!table) return;

    const type = document.querySelector('input[name="adj_type"]:checked').value;
    const applyTo = document.querySelector('input[name="adj_apply_to"]:checked').value;
    const method = document.querySelector('input[name="adj_method"]:checked').value;
    const value = parseFloat(document.getElementById('adj-value-input').value);
    const description = document.getElementById('adj-description-input').value.trim();

    if (!description || isNaN(value) || value < 0) {
        showMessage('Vui lòng nhập đầy đủ và chính xác thông tin!', 'error');
        return;
    }

    if (!table.adjustments) table.adjustments = [];
    table.adjustments.push({ id: `adj-${Date.now()}`, type, applyTo, method, value, description });

    try {
        // GỌI API CHUYÊN DỤNG, AN TOÀN CHO USER
        const updatedTableData = await DataService.updateBillDetails(selectedTableId, {
            adjustments: table.adjustments
        });

        // Cập nhật lại dữ liệu client với phản hồi từ server
        tables[selectedTableId] = updatedTableData.table;
        
        await populateSidebar(tables[selectedTableId]);
        adjustmentModal.style.display = 'none';
        showMessage('Đã áp dụng thành công!', 'success');
    } catch (error) {
        showMessage(`Lỗi khi áp dụng: ${error.message}`, 'error');
        // Tải lại dữ liệu để đảm bảo đồng bộ
        tables = await DataService.getTables();
        await renderTableCards();
    }
}
    // THAY THẾ TOÀN BỘ HÀM CŨ BẰNG HÀM NÀY
window.removeAdjustment = async function(tableId, adjustmentId) {
    const table = tables[tableId];
    if (!table || !table.adjustments) return;

    table.adjustments = table.adjustments.filter(adj => adj.id !== adjustmentId);

    try {
        // GỌI API CHUYÊN DỤNG, AN TOÀN CHO USER
        const updatedTableData = await DataService.updateBillDetails(tableId, {
            adjustments: table.adjustments
        });
        
        // Cập nhật lại dữ liệu client
        tables[tableId] = updatedTableData.table;
        await populateSidebar(tables[tableId]);
    } catch (error) {
        showMessage(`Lỗi khi xóa: ${error.message}`, 'error');
        // Tải lại dữ liệu để đảm bảo đồng bộ
        tables = await DataService.getTables();
        await renderTableCards();
    }
}
    function renderAdjustments(table, bill) {
        const container = document.getElementById('adjustments-list');
        if (!container) return;
        container.innerHTML = '';
        const adjustmentDetails = bill.adjustmentDetails || [];

        adjustmentDetails.forEach(adj => {
            const item = document.createElement('div');
            item.style.cssText = 'display: flex; justify-content: space-between; font-size: 14px; padding: 4px 0;';
            let detailText = adj.description;
            if (adj.method === 'percentage') {
                detailText += ` (${adj.value}%)`;
            }
            const amountColor = adj.calculatedAmount < 0 ? '#d32f2f' : '#388e3c';
            item.innerHTML = `
                <span>${detailText}</span>
                <span style="font-weight: 600; color: ${amountColor};">
                    ${formatCurrency(adj.calculatedAmount)}đ
                    <button onclick="removeAdjustment('${selectedTableId}', '${adj.id}')" style="background: none; border: none; color: #aaa; cursor: pointer; font-size: 16px;">&times;</button>
                </span>`;
            container.appendChild(item);
        });
    }
    tabButtons.forEach(button => button.addEventListener('click', async () => {
        tabButtons.forEach(btn => btn.classList.remove('active'));
        button.classList.add('active');
        tabContents.forEach(content => content.classList.remove('active'));
        document.getElementById(button.dataset.tab).classList.add('active');
        if (button.dataset.tab === 'menu-tab') await renderMenu();
        if (button.dataset.tab === 'saved-bills-tab') renderSavedBills();
    }));
    window.addEventListener('click', (event) => {
        if (event.target === transferModal) transferModal.style.display = 'none';
        if (event.target === tableModal) closeTableModal();
        if (event.target === adjustmentModal) adjustmentModal.style.display = 'none';
        if (event.target === document.getElementById('zone-management-modal')) closeZoneManagementModal();
        if (event.target === document.getElementById('customer-selection-modal')) closeCustomerSelectionModal();
    });
    document.getElementById('bill-search-input').addEventListener('input', () => { currentPage=1; renderSavedBills(); });
    document.getElementById('bill-sort-select').addEventListener('change', () => { currentPage=1; renderSavedBills(); });
    let currentTableIdForCustomerSelection = null;
    async function openCustomerSelectionModal(tableId) {
        currentTableIdForCustomerSelection = tableId;
        const modal = document.getElementById('customer-selection-modal');
        const searchInput = document.getElementById('customer-search-modal-input');
        const listContainer = document.getElementById('customer-selection-list');
        const customers = await DataService.getCustomers();
        const renderCustomerList = (filteredCustomers = customers) => {
            listContainer.innerHTML = '';
            if (!filteredCustomers || filteredCustomers.length === 0) { listContainer.innerHTML = '<p style="text-align:center; padding: 20px; color: #888;">Không tìm thấy khách hàng.</p>'; return; }
            filteredCustomers.forEach(customer => {
                const item = document.createElement('div');
                item.dataset.customerId = customer.id;
                item.innerHTML = `<strong>${customer.name}</strong> - SĐT: ${customer.phone}`;
                item.style.cssText = "padding: 15px; border-bottom: 1px solid #f0f0f0; cursor: pointer; transition: background-color 0.2s;";
                item.onmouseover = () => { item.style.backgroundColor = '#f9f9f9'; };
                item.onmouseout = () => { item.style.backgroundColor = 'transparent'; };
                listContainer.appendChild(item);
            });
        };
        searchInput.value = '';
        renderCustomerList();
        searchInput.oninput = () => {
            const query = searchInput.value.toLowerCase().trim();
            const filtered = customers.filter(c => c.name.toLowerCase().includes(query) || (c.phone && c.phone.includes(query)));
            renderCustomerList(filtered);
        };
        modal.style.display = 'flex';
    }
    // THAY THẾ TOÀN BỘ HÀM CŨ BẰNG HÀM NÀY
async function assignCustomerToTable(customerId) {
    if (!currentTableIdForCustomerSelection || !tables[currentTableIdForCustomerSelection]) return;

    const tableId = currentTableIdForCustomerSelection;
    const table = tables[tableId];

    try {
        // GỌI API CHUYÊN DỤNG, AN TOÀN CHO USER
        const updatedTableData = await DataService.updateBillDetails(tableId, {
            customerId: customerId
        });

        // Cập nhật lại dữ liệu client
        tables[tableId] = updatedTableData.table;

        await populateSidebar(tables[tableId]);
        const allCustomers = await DataService.getCustomers();
        const selectedCustomer = allCustomers.find(c => c.id === customerId);
        if (selectedCustomer) {
            showMessage(`Đã gán khách hàng "${selectedCustomer.name}" cho bàn ${table.name}.`);
        }
        closeCustomerSelectionModal();
    } catch (error) {
        showMessage(`Lỗi khi gán khách hàng: ${error.message}`, 'error');
        // Tải lại dữ liệu để đảm bảo đồng bộ
        tables = await DataService.getTables();
        await renderTableCards();
    }
}
    function closeCustomerSelectionModal() {
        const modal = document.getElementById('customer-selection-modal');
        if (modal) modal.style.display = 'none';
        currentTableIdForCustomerSelection = null;
    }
    document.getElementById('customer-selection-list').addEventListener('click', (event) => {
        const clickedItem = event.target.closest('[data-customer-id]');
        if (clickedItem) {
            assignCustomerToTable(clickedItem.dataset.customerId);
        }
    });

    // =======================================================
    // === DI CHUYỂN LOGIC XỬ LÝ THANH TOÁN VÀO ĐÚNG CHỖ ===
    // =======================================================
    document.getElementById('payment-form').addEventListener('submit', async function(event) {
        event.preventDefault();
        const tableId = this.dataset.tableId;
        const paymentMethod = document.getElementById('payment-method-select').value;

        if (!paymentMethod) {
            showMessage('Vui lòng chọn phương thức thanh toán!', 'error');
            return;
        }

        // THÊM: Kiểm tra nếu chọn thanh toán ngân hàng mà chưa cài đặt
        if (paymentMethod === 'Ngân hàng') {
            const paymentSettings = await DataService.getPaymentSettings();
            if (!paymentSettings || !paymentSettings.bankId || !paymentSettings.accountNumber) {
                showMessage('Chức năng thanh toán QR chưa được cài đặt. Vui lòng vào mục Cài đặt > Cài đặt Thanh toán để cấu hình.', 'error');
                return;
            }
        }


        const table = tables[tableId];
        if (!table || table.status !== 'Đang chơi') {
            showMessage('Bàn không ở trạng thái "Đang chơi"!', 'error');
            return;
        }

        const finalBill = calculateBill(table);
        const newInvoiceId = generateInvoiceId(table.name);

        const billDataForServer = {
            id: newInvoiceId,
            tableId: tableId,
            tableName: table.name,
            startTime: table.startTime,
            endTime: Date.now(),
            products: [...table.products],
            totalAmount: Math.round(finalBill.total), // <-- SỬA LỖI: Làm tròn tổng tiền
            playingCost: finalBill.playingCost,
            productsCost: finalBill.productsCost,
            priceListId: table.priceListId,
            pricePerHourApplied: finalBill.pricePerHour,
            adjustments: [...(table.adjustments || [])],
            adjustmentDetails: finalBill.adjustmentDetails,
            customerId: table.customerId || null,
            paymentMethod: paymentMethod // Lưu lại phương thức thanh toán
        };

        try {
            // GỌI API THANH TOÁN CHUYÊN DỤNG
            await DataService.processPayment(tableId, billDataForServer);

            // Server đã xử lý xong, giờ chỉ cần cập nhật giao diện
            document.getElementById('payment-modal').style.display = 'none';
            showMessage('Thanh toán thành công!', 'success');
            
            // In hóa đơn
            await printBill(billDataForServer);
            const overlay = document.getElementById('payment-success-overlay');
            overlay.style.display = 'flex';
            setTimeout(() => { overlay.style.display = 'none'; }, 2500);

            // Tải lại toàn bộ dữ liệu từ server để đảm bảo đồng bộ
            await initializeData(); 
            
            // Render lại giao diện với dữ liệu mới nhất
            await renderTableCards();
            selectAndShowBill(null); // Đóng sidebar
            renderSavedBills();
            await renderMenu();

        } catch (error) {
            console.error("Lỗi khi xử lý thanh toán:", error);
            showMessage(`Lỗi thanh toán: ${error.message}`, 'error');
        }
    });

    // Sự kiện đóng modal thanh toán
    document.querySelector('#payment-modal .modal-close').addEventListener('click', () => {
        document.getElementById('payment-modal').style.display = 'none';
    });
    document.getElementById('cancel-payment-btn').addEventListener('click', () => {
        document.getElementById('payment-modal').style.display = 'none';
    });

    // --- KHỞI TẠO ---
    await initializeData();
    await renderZoneTabs();
    await renderTableCards();
    updateQuickDashboard();
    await renderMenu();
    renderSavedBills();
    startGlobalTimer(); // <- SỬ DỤNG HÀM TIMER ĐÃ TỐI ƯU
    await handleAutoCheckinFromBooking();
});

async function loadInvoiceSettings() {
    let lastKnownLogo = sessionStorage.getItem('lastKnownLogoUrl');
    try {
        const invoiceSettings = await DataService.getInvoiceFormSettings() || {};
        const generalSettings = await DataService.getGeneralFormSettings() || {};
        if (invoiceSettings['logo-data-url']) {
            sessionStorage.setItem('lastKnownLogoUrl', invoiceSettings['logo-data-url']);
            lastKnownLogo = invoiceSettings['logo-data-url'];
        }
        return {
            mainTitle: invoiceSettings['invoice-main-title'] || 'HÓA ĐƠN THANH TOÁN',
            showStoreName: invoiceSettings['show-store-name'] !== false, 
            showAddress: invoiceSettings['show-address'] !== false, 
            showPhone: invoiceSettings['show-phone'] !== false,
            showTaxCode: invoiceSettings['show-tax-code'] === true, 
            showCashier: invoiceSettings['show-cashier'] === 'yes',
            footerText: invoiceSettings['invoice-footer-text'] || 'Cảm ơn quý khách và hẹn gặp lại!',
            storeName: generalSettings['store-name'] || 'BI-A OXU', 
            address: generalSettings['address'] || '', 
            phone: generalSettings['phone'] || '',
            taxCode: generalSettings['tax-code'] || '', 
            showLogo: invoiceSettings['show-logo'] === 'yes', 
            logoDataUrl: invoiceSettings['logo-data-url'] || lastKnownLogo,
            // START: THAY ĐỔI
            showQRCode: invoiceSettings['show-qr-code'] === 'yes'
            // END: THAY ĐỔI
        };
    } catch (e) {
        console.error("Lỗi khi tải cài đặt hóa đơn:", e);
        return {
            mainTitle: 'HÓA ĐƠN THANH TOÁN', 
            showStoreName: true, 
            showAddress: true, 
            showPhone: true,
            showTaxCode: false, 
            showCashier: true, 
            footerText: 'Cảm ơn quý khách và hẹn gặp lại!',
            storeName: 'BI-A MeoLa', 
            address: '', 
            phone: '', 
            taxCode: '', 
            showLogo: true, 
            logoDataUrl: lastKnownLogo,
            // START: THAY ĐỔI
            showQRCode: false
            // END: THAY ĐỔI
        };
    }
}