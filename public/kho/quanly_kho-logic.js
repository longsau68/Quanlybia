document.addEventListener('DOMContentLoaded', async () => {
        // === KIỂM TRA & PHÂN QUYỀN ===
        const userRole = sessionStorage.getItem('userRole');
        let permissions = {};
        async function checkPagePermission() {
            const PAGE_FEATURE_ID = 'quanly_kho';
            if (userRole === 'user') {
                permissions = await DataService.getPermissions() || {};
                const hasAccess = permissions[PAGE_FEATURE_ID] && permissions[PAGE_FEATURE_ID].access === true;
                if (!hasAccess) {
                    document.body.style.display = 'none';
                    alert('Bạn không có quyền truy cập chức năng này.');
                    window.location.href = 'index.html';
                }
            }
        }
        await checkPagePermission();
    
        const khoPermissions = permissions.quanly_kho || {};
        const canAdd = userRole === 'admin' || khoPermissions.can_add === true;
        const canEdit = userRole === 'admin' || khoPermissions.can_edit === true;
        const canDelete = userRole === 'admin' || khoPermissions.can_delete === true;
        const canAddKho = userRole === 'admin' || khoPermissions.can_add_kho === true;
        
        // --- DOM & BIẾN TOÀN CỤC ---
        let inventory = [];
        let rawMaterials = [];
        let crudHistory = [];
        let stockInHistory = [];
        let currentTab = 'items-tab';
        
        const messageBox = document.getElementById('message-box');
        const tabButtons = document.querySelectorAll('.tab-btn');
        const contentWrapper = document.querySelector('.content-wrapper');
        const toggleHistoryBtn = document.getElementById('toggle-history-btn');
        const tabContents = document.querySelectorAll('.tab-content');
        const addBtn = document.getElementById('add-btn');
        const stockInBtn = document.getElementById('stock-in-btn');
        const historyListBody = document.getElementById('history-list-body');
    
        // Modals
        const itemModal = document.getElementById('item-modal');
        const materialModal = document.getElementById('material-modal');
        const stockInModal = document.getElementById('stock-in-modal');
    
        // Bảng
        const inventoryTableBody = document.getElementById('inventory-table-body');
        const materialsTableBody = document.getElementById('materials-table-body');
        const stockInHistoryTableBody = document.getElementById('stock-in-history-table-body');

        // === BIẾN MỚI CHO TÌM KIẾM & PHÂN TRANG ===
        let paginationState = {
            items: { currentPage: 1, rowsPerPage: 10, data: [] },
            materials: { currentPage: 1, rowsPerPage: 10, data: [] },
            history: { currentPage: 1, rowsPerPage: 10, data: [] }
        };
        const searchInputs = {
            items: document.getElementById('items-search'),
            materials: document.getElementById('materials-search'),
            history: document.getElementById('history-search')
        };
    
        // --- LOGIC CHÍNH ---
    
        async function loadData() {
    [inventory, rawMaterials, crudHistory, stockInHistory] = await Promise.all([
        DataService.getMenuItems(),
        DataService.getRawMaterials(),
        DataService.getCrudHistory(),
        DataService.getStockInHistory()
    ]);
    
    // Thêm các dòng này để đảm bảo biến luôn là mảng
    inventory = inventory || [];
    rawMaterials = rawMaterials || [];
    crudHistory = crudHistory || [];
    stockInHistory = stockInHistory || [];

    inventory.forEach(item => { if (!item.recipe) item.recipe = []; });
}
    
        async function saveAllData() {
            await Promise.all([
                DataService.saveMenuItems(inventory),
                DataService.saveRawMaterials(rawMaterials),
                DataService.saveCrudHistory(crudHistory),
                DataService.saveStockInHistory(stockInHistory)
            ]);
        }
        
        function renderAll() {
            // Cập nhật dữ liệu và render lại tab hiện tại
            filterAndPaginateData(); 
            renderCrudHistory();
        }
    
        // --- CÁC HÀM RENDER (ĐƯỢC CẬP NHẬT) ---
    
        // Tối ưu hóa hàm renderInventoryTable
function renderInventoryTable(dataToRender) {
    if (dataToRender.length === 0) {
        inventoryTableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 20px;">Không tìm thấy mặt hàng nào.</td></tr>';
        return;
    }

    const rowsHTML = dataToRender.map(item => {
        let stockDisplay = '';
        if (item.isComposed) {
            const canMake = calculateCanMakeQuantity(item);
            stockDisplay = `<span style="font-weight: bold; color: ${canMake > 0 ? 'var(--success-color)' : 'var(--danger-color)'}">${canMake}</span>`;
        } else {
            const stock = item.quantity || 0;
            stockDisplay = stock <= 0 ? `<span class="out-of-stock">Hết hàng</span>` : stock;
        }
        
        let actionsHTML = '';
        if (canEdit || canDelete) {
            actionsHTML += '<td class="actions">';
            if(canEdit) actionsHTML += `<button class="edit-btn" data-id="${item.id}" title="Sửa"><i class="fa-solid fa-pen-to-square"></i></button>`;
            if(canDelete) actionsHTML += `<button class="delete-btn" data-id="${item.id}" title="Xóa"><i class="fa-solid fa-trash-can"></i></button>`;
            actionsHTML += '</td>';
        }

        return `
            <tr>
                <td data-label="Hình ảnh"><img src="${item.image || 'https://placehold.co/50x50/cccccc/ffffff?text=No+Img'}" alt="${item.name}"></td>
                <td data-label="Tên mặt hàng">${item.name}</td>
                <td data-label="Giá bán">${formatCurrency(item.price)}đ</td>
                <td data-label="Tồn kho">${stockDisplay}</td>
                <td data-label="Loại">${item.isComposed ? 'Món chế biến' : 'Hàng bán sẵn'}</td>
                ${actionsHTML}
            </tr>`;
    }).join('');

    inventoryTableBody.innerHTML = rowsHTML;
}
    
       function renderMaterialsTable(dataToRender) {
    if (dataToRender.length === 0) {
        materialsTableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 20px;">Không tìm thấy nguyên vật liệu.</td></tr>';
        return;
    }

    const rowsHTML = dataToRender.map(mat => {
        let actionsHTML = '';
        if (canEdit || canDelete) {
            actionsHTML += '<td class="actions">';
            if (canEdit) actionsHTML += `<button class="edit-btn" data-id="${mat.id}" title="Sửa"><i class="fa-solid fa-pen-to-square"></i></button>`;
            if (canDelete) actionsHTML += `<button class="delete-btn" data-id="${mat.id}" title="Xóa"><i class="fa-solid fa-trash-can"></i></button>`;
            actionsHTML += '</td>';
        }

        return `
            <tr>
                <td data-label="Tên NVL">${mat.name}</td>
                <td data-label="Đơn vị">${mat.unit}</td>
                <td data-label="Giá vốn">${formatCurrency(mat.cost_price || 0)}đ</td>
                <td data-label="Tồn kho">${mat.quantity || 0}</td>
                ${actionsHTML}
            </tr>`;
    }).join('');

    materialsTableBody.innerHTML = rowsHTML;
}
    
       function renderStockInHistoryTable(dataToRender) {
    if (dataToRender.length === 0) {
        stockInHistoryTableBody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 20px;">Không có lịch sử nhập kho.</td></tr>';
        return;
    }

    const rowsHTML = dataToRender.map(entry => {
        const totalCost = (entry.quantity || 0) * (entry.cost || 0);
        return `
            <tr>
                <td data-label="Ngày nhập">${entry.timestamp}</td>
                <td data-label="Tên sản phẩm">${entry.productName}</td>
                <td data-label="Số lượng">${entry.quantity}</td>
                <td data-label="Giá vốn">${formatCurrency(entry.cost)}đ</td>
                <td data-label="Tổng tiền">${formatCurrency(totalCost)}đ</td>
                <td class="actions">
                     ${canEdit ? `<button class="edit-btn stock-in-edit-btn" data-id="${entry.id}"><i class="fa-solid fa-pen-to-square"></i></button>` : ''}
                     ${canDelete ? `<button class="delete-btn stock-in-delete-btn" data-id="${entry.id}"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                </td>
            </tr>`;
    }).join('');

    stockInHistoryTableBody.innerHTML = rowsHTML;
}
    
        function renderCrudHistory() {
            historyListBody.innerHTML = '';
            if (crudHistory.length === 0) {
                historyListBody.innerHTML = `<li style="text-align: center; color: #888; font-size: 14px; padding: 15px;">Chưa có lịch sử thao tác.</li>`;
                return;
            }
            crudHistory.slice(0, 50).forEach(entry => {
                const li = document.createElement('li');
                li.className = 'history-item';
                let iconClass = '', iconName = '';
                if (entry.action === 'add') { iconClass = 'add'; iconName = 'plus'; } 
                else if (entry.action === 'edit') { iconClass = 'edit'; iconName = 'pen-to-square'; } 
                else if (entry.action === 'delete') { iconClass = 'delete'; iconName = 'trash-can'; }
                li.innerHTML = `
                    <div class="history-icon ${iconClass}"><i class="fa-solid fa-${iconName}"></i></div>
                    <div class="history-details">
                        <p class="item-name">${entry.details}</p>
                        <p class="timestamp"><i class="fa-solid fa-clock"></i> ${entry.timestamp}</p>
                    </div>`;
                historyListBody.appendChild(li);
            });
        }

        // === HÀM MỚI CHO TÌM KIẾM VÀ PHÂN TRANG ===

        function filterAndPaginateData() {
            // Lọc dữ liệu dựa trên input tìm kiếm
            const itemsSearchTerm = searchInputs.items.value.toLowerCase();
            paginationState.items.data = inventory.filter(item => item.name.toLowerCase().includes(itemsSearchTerm));

            const materialsSearchTerm = searchInputs.materials.value.toLowerCase();
            paginationState.materials.data = rawMaterials.filter(mat => mat.name.toLowerCase().includes(materialsSearchTerm));
            
            const historySearchTerm = searchInputs.history.value.toLowerCase();
            paginationState.history.data = stockInHistory
                .sort((a, b) => new Date(b.rawTimestamp) - new Date(a.rawTimestamp))
                .filter(entry => entry.productName.toLowerCase().includes(historySearchTerm));

            // Reset trang về 1 nếu đang ở trang không tồn tại
            if (paginationState.items.currentPage > Math.ceil(paginationState.items.data.length / paginationState.items.rowsPerPage)) {
                 paginationState.items.currentPage = 1;
            }
            if (paginationState.materials.currentPage > Math.ceil(paginationState.materials.data.length / paginationState.materials.rowsPerPage)) {
                 paginationState.materials.currentPage = 1;
            }
             if (paginationState.history.currentPage > Math.ceil(paginationState.history.data.length / paginationState.history.rowsPerPage)) {
                 paginationState.history.currentPage = 1;
            }
            
            // Render dữ liệu cho trang hiện tại
            renderCurrentTabData();
        }

        // TẠO HÀM MỚI để render tab hiện tại
function renderCurrentTabData() {
    switch (currentTab) {
        case 'items-tab':
            const itemsState = paginationState.items;
            const itemsStart = (itemsState.currentPage - 1) * itemsState.rowsPerPage;
            const itemsEnd = itemsStart + itemsState.rowsPerPage;
            renderInventoryTable(itemsState.data.slice(itemsStart, itemsEnd));
            renderPaginationControls('items', document.getElementById('items-pagination'), itemsState);
            break;
        case 'materials-tab':
            const materialsState = paginationState.materials;
            const materialsStart = (materialsState.currentPage - 1) * materialsState.rowsPerPage;
            const materialsEnd = materialsStart + materialsState.rowsPerPage;
            renderMaterialsTable(materialsState.data.slice(materialsStart, materialsEnd));
            renderPaginationControls('materials', document.getElementById('materials-pagination'), materialsState);
            break;
        case 'history-tab':
            const historyState = paginationState.history;
            const historyStart = (historyState.currentPage - 1) * historyState.rowsPerPage;
            const historyEnd = historyStart + historyState.rowsPerPage;
            renderStockInHistoryTable(historyState.data.slice(historyStart, historyEnd));
            renderPaginationControls('history', document.getElementById('history-pagination'), historyState);
            break;
    }
}

        function renderPaginationControls(type, container, state) {
            container.innerHTML = '';
            const totalPages = Math.ceil(state.data.length / state.rowsPerPage);
            if (totalPages <= 1) return;

            const prevButton = document.createElement('button');
            prevButton.innerHTML = '&laquo; Trước';
            prevButton.disabled = state.currentPage === 1;
            prevButton.addEventListener('click', () => {
                if (state.currentPage > 1) {
                    state.currentPage--;
                    renderCurrentTabData();
                }
            });

            const pageInfo = document.createElement('span');
            pageInfo.className = 'page-info';
            pageInfo.textContent = `Trang ${state.currentPage} / ${totalPages}`;

            const nextButton = document.createElement('button');
            nextButton.innerHTML = 'Sau &raquo;';
            nextButton.disabled = state.currentPage === totalPages;
            nextButton.addEventListener('click', () => {
                if (state.currentPage < totalPages) {
                    state.currentPage++;
                    renderCurrentTabData();
                }
            });

            container.appendChild(prevButton);
            container.appendChild(pageInfo);
            container.appendChild(nextButton);
        }
        
        // --- HÀM TIỆN ÍCH ---
        const formatCurrency = (amount) => new Intl.NumberFormat('vi-VN').format(amount || 0);
        const generateUniqueId = (prefix) => `${prefix}_${Math.random().toString(36).substring(2, 11)}`;
        function debounce(func, delay) {
            let timeout;
        return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), delay);
         };
        } 
        function showMessage(msg, type = 'success') {
            messageBox.textContent = msg;
            messageBox.style.backgroundColor = type === 'error' ? '#f44336' : '#4caf50';
            messageBox.style.display = 'block';
            setTimeout(() => { messageBox.style.display = 'none'; }, 3000);
        }
        
        function calculateCanMakeQuantity(item) {
            if (!item.isComposed || !item.recipe || item.recipe.length === 0) return Infinity;
            let maxCanMake = Infinity;
            for (const recipeItem of item.recipe) {
                const material = rawMaterials.find(m => m.id === recipeItem.rawMaterialId);
                if (!material || (material.quantity || 0) <= 0) return 0;
                const canMakeFromThis = Math.floor(material.quantity / recipeItem.amount);
                if (canMakeFromThis < maxCanMake) maxCanMake = canMakeFromThis;
            }
            return maxCanMake;
        }
    
        async function addCrudHistory(action, details) {
            crudHistory.unshift({
                timestamp: new Date().toLocaleString('vi-VN'),
                action,
                details
            });
            if (crudHistory.length > 50) crudHistory.pop();
            await DataService.saveCrudHistory(crudHistory);
            renderCrudHistory();
        }
    
        async function addStockInExpenseToLedger(stockInData) {
            try {
                let transactions = await DataService.getTransactions();
                let expenseCategories = await DataService.getExpenseCategories();
                const expenseCategoryName = "Chi phí nhập hàng";
                if (!expenseCategories.some(cat => cat.name === expenseCategoryName)) {
                    expenseCategories.push({
                        id: `cat_${Date.now()}`,
                        name: expenseCategoryName,
                        description: "Các chi phí liên quan đến việc nhập hàng hóa, nguyên vật liệu."
                    });
                    await DataService.saveExpenseCategories(expenseCategories);
                }
                const newExpense = {
                    id: `PC-Kho-${String(Math.floor(Math.random() * 100000000)).padStart(8, '0')}`, 
                    type: 'expense',
                    source: stockInData.source, // SỬ DỤNG NGUỒN QUỸ TỪ DỮ LIỆU ĐẦU VÀO
                    description: `Chi tiền nhập kho: ${stockInData.quantity} ${stockInData.productName}`,
                    amount: stockInData.totalCost,
                    category: expenseCategoryName,
                    date: new Date().toISOString(),
                    linkedStockInId: stockInData.historyId 
                };
                transactions.unshift(newExpense);
                await DataService.saveTransactions(transactions);
            } catch (error) {
                console.error("Lỗi khi tạo phiếu chi tự động:", error);
                showMessage("Có lỗi xảy ra khi tạo phiếu chi tự động!", "error");
            }
        }
        
        toggleHistoryBtn.addEventListener('click', () => {
            contentWrapper.classList.toggle('history-visible');
        });
    
        // --- XỬ LÝ SỰ KIỆN ---

        const debouncedSearch = debounce(() => {
            paginationState.items.currentPage = 1;
            paginationState.materials.currentPage = 1;
            paginationState.history.currentPage = 1;
            filterAndPaginateData();
        }, 300); // Chờ 300ms sau khi người dùng ngừng gõ

        // Gán sự kiện keyup để gọi hàm debounced
        Object.values(searchInputs).forEach(input => {
            input.addEventListener('keyup', debouncedSearch);
        });
        

        tabButtons.forEach(button => {
            button.addEventListener('click', () => {
                currentTab = button.dataset.tab;
                tabButtons.forEach(btn => btn.classList.remove('active'));
                tabContents.forEach(content => content.classList.remove('active'));
                button.classList.add('active');
                document.getElementById(currentTab).classList.add('active');
                 renderCurrentTabData();
                
                const isStockInTab = currentTab === 'history-tab';
                addBtn.style.display = isStockInTab ? 'none' : 'inline-flex';
                stockInBtn.style.display = isStockInTab ? 'inline-flex' : 'none';
    
                if (currentTab === 'items-tab') addBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Thêm Thành phẩm';
                else if (currentTab === 'materials-tab') addBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Thêm Nguyên vật liệu';
            });
        });
    
        addBtn.addEventListener('click', () => {
            if(!canAdd) { showMessage('Bạn không có quyền thực hiện chức năng này.', 'error'); return; }
            if (currentTab === 'items-tab') openItemModal();
            else if (currentTab === 'materials-tab') openMaterialModal();
        });
    
        stockInBtn.addEventListener('click', () => {
            if(!canAddKho) { showMessage('Bạn không có quyền thực hiện chức năng này.', 'error'); return; }
            openStockInModal();
        });
        
        document.querySelectorAll('.modal').forEach(modal => {
            const closeBtn = modal.querySelector('.close-btn');
            if(closeBtn) closeBtn.addEventListener('click', () => {
                modal.classList.remove('visible');
            });
            modal.addEventListener('click', (e) => { 
                if (e.target === modal) modal.classList.remove('visible');  
            });
        });
    
        const itemForm = document.getElementById('item-form');
        const isComposedCheckbox = document.getElementById('modal-item-is-composed');
        const recipeSection = document.getElementById('recipe-section');

        isComposedCheckbox.addEventListener('change', () => {
            recipeSection.style.display = isComposedCheckbox.checked ? 'block' : 'none';
        });

        function openItemModal(itemToEdit = null) {
            itemForm.reset();
            recipeSection.style.display = 'none';
            document.getElementById('recipe-list').innerHTML = '';

            if (itemToEdit) {
                document.getElementById('modal-title').textContent = 'Cập nhật Sản Phẩm';
                document.getElementById('item-id').value = itemToEdit.id;
                document.getElementById('modal-item-name').value = itemToEdit.name;
                document.getElementById('modal-item-price').value = itemToEdit.price;
                document.getElementById('modal-item-image').value = itemToEdit.image;
                isComposedCheckbox.checked = itemToEdit.isComposed;
                if (itemToEdit.isComposed) {
                    recipeSection.style.display = 'block';
                    populateRecipeList(itemToEdit.recipe);
                }
            } else {
                document.getElementById('modal-title').textContent = 'Thêm Sản Phẩm Mới';
                document.getElementById('item-id').value = '';
            }
            populateRecipeMaterialSelect();
            itemModal.classList.add('visible');
        }

        function populateRecipeMaterialSelect() {
            const select = document.getElementById('recipe-material-select');
            select.innerHTML = '<option value="" selected disabled>-- Vui lòng chọn một nguyên liệu --</option>'; 
            rawMaterials.forEach(mat => {
                select.innerHTML += `<option value="${mat.id}">${mat.name} (${mat.unit})</option>`;
            });
        }

        function populateRecipeList(recipe = []) {
            const list = document.getElementById('recipe-list');
            list.innerHTML = '';
            recipe.forEach(item => {
                const material = rawMaterials.find(m => m.id === item.rawMaterialId);
                if (material) {
                    const li = document.createElement('li');
                    li.dataset.materialId = item.rawMaterialId;
                    li.dataset.amount = item.amount;
                    li.innerHTML = `
                        <span>${material.name} - <b>${item.amount}</b> ${material.unit}</span>
                        <button type="button" class="delete-btn" style="color: #aaa;"><i class="fa-solid fa-times"></i></button>`;
                    li.querySelector('button').onclick = () => li.remove();
                    list.appendChild(li);
                }
            });
        }
        
        document.getElementById('add-to-recipe-btn').addEventListener('click', () => {
            const materialId = document.getElementById('recipe-material-select').value;
            const amount = parseFloat(document.getElementById('recipe-amount-input').value);
            if (!materialId || isNaN(amount) || amount <= 0) {
                showMessage('Vui lòng chọn nguyên liệu và nhập số lượng hợp lệ.', 'error');
                return;
            }
            const material = rawMaterials.find(m => m.id === materialId);
            if (document.querySelector(`#recipe-list li[data-material-id="${materialId}"]`)) {
                showMessage('Nguyên liệu này đã có trong công thức.', 'error');
                return;
            }
            
            const list = document.getElementById('recipe-list');
            const li = document.createElement('li');
            li.dataset.materialId = materialId;
            li.dataset.amount = amount;
            li.innerHTML = `
                <span>${material.name} - <b>${amount}</b> ${material.unit}</span>
                <button type="button" class="delete-btn" style="color: #aaa;"><i class="fa-solid fa-times"></i></button>`;
            li.querySelector('button').onclick = () => li.remove();
            list.appendChild(li);
            document.getElementById('recipe-amount-input').value = '';
        });
        
        itemForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('item-id').value;
            const name = document.getElementById('modal-item-name').value.trim();
            const isComposed = document.getElementById('modal-item-is-composed').checked;
            if (inventory.some(i => i.name.toLowerCase() === name.toLowerCase() && i.id !== id)) {
                showMessage('Tên sản phẩm đã tồn tại.', 'error'); return;
            }
            const newItemData = {
                name: name, price: parseFloat(document.getElementById('modal-item-price').value),
                image: document.getElementById('modal-item-image').value.trim(), isComposed: isComposed, recipe: []
            };
            if (newItemData.isComposed) {
                document.querySelectorAll('#recipe-list li').forEach(li => {
                    newItemData.recipe.push({ rawMaterialId: li.dataset.materialId, amount: parseFloat(li.dataset.amount) });
                });
            }
            if (id) {
                const index = inventory.findIndex(i => i.id === id);
                inventory[index] = { ...inventory[index], ...newItemData };
                await addCrudHistory('edit', `Cập nhật thành phẩm: ${name}`);
            } else {
                newItemData.id = generateUniqueId('item');
                if(!newItemData.isComposed) newItemData.quantity = 0;
                inventory.push(newItemData);
                await addCrudHistory('add', `Thêm thành phẩm mới: ${name}`);
            }
            await saveAllData();
            renderAll();
            itemModal.classList.remove('visible');
            showMessage(id ? 'Cập nhật thành công!' : 'Thêm mới thành công!');
        });

        const materialForm = document.getElementById('material-form');
        function openMaterialModal(matToEdit = null) {
            materialForm.reset();
            if (matToEdit) {
                document.getElementById('material-modal-title').textContent = 'Cập nhật Nguyên vật liệu';
                document.getElementById('material-id').value = matToEdit.id;
                document.getElementById('material-name').value = matToEdit.name;
                document.getElementById('material-unit').value = matToEdit.unit;
            } else {
                document.getElementById('material-modal-title').textContent = 'Thêm Nguyên vật liệu';
                document.getElementById('material-id').value = '';
            }
            materialModal.classList.add('visible');
        }
        materialForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const id = document.getElementById('material-id').value;
            const name = document.getElementById('material-name').value.trim();
            if(rawMaterials.some(m => m.name.toLowerCase() === name.toLowerCase() && m.id !== id)) {
                showMessage('Tên nguyên vật liệu đã tồn tại.', 'error'); return;
            }
            const newMatData = { name: name, unit: document.getElementById('material-unit').value.trim() };
            if (id) {
                const index = rawMaterials.findIndex(m => m.id === id);
                rawMaterials[index] = { ...rawMaterials[index], ...newMatData };
                await addCrudHistory('edit', `Cập nhật NVL: ${name}`);
            } else {
                newMatData.id = generateUniqueId('mat');
                newMatData.quantity = 0;
                newMatData.cost_price = 0;
                rawMaterials.push(newMatData);
                await addCrudHistory('add', `Thêm NVL mới: ${name}`);
            }
            await saveAllData();
            renderAll();
            materialModal.classList.remove('visible');
            showMessage(id ? 'Cập nhật thành công!' : 'Thêm mới thành công!');
        });

        const stockInForm = document.getElementById('stock-in-form');
        const stockInTypeButtons = stockInModal.querySelectorAll('.stock-in-type-selector button');
        const stockInProductSelect = document.getElementById('stock-in-product-select');
        
        function updateStockInProductList() {
            const activeType = stockInModal.querySelector('.stock-in-type-selector button.active').dataset.type;
            let optionsHTML = ''; 
            if (activeType === 'material') {
                stockInProductSelect.previousElementSibling.textContent = 'Chọn nguyên vật liệu';
                optionsHTML = '<option value="" selected disabled>-- Vui lòng chọn nguyên vật liệu --</option>';
                if (rawMaterials.length > 0) {
                    rawMaterials.forEach(mat => { optionsHTML += `<option value="${mat.id}">${mat.name}</option>`; });
                }
            } else {
                stockInProductSelect.previousElementSibling.textContent = 'Chọn hàng bán sẵn';
                optionsHTML = '<option value="" selected disabled>-- Vui lòng chọn hàng bán sẵn --</option>';
                const purchasableItems = inventory.filter(item => !item.isComposed);
                if (purchasableItems.length > 0) {
                    purchasableItems.forEach(item => { optionsHTML += `<option value="${item.id}">${item.name}</option>`; });
                }
            }
            stockInProductSelect.innerHTML = optionsHTML;
        }

        function openStockInModal(entryToEdit = null) {
            stockInForm.reset();
            document.getElementById('stock-in-history-id').value = '';

            if (entryToEdit) {
                document.getElementById('stock-in-modal-title').textContent = 'Cập nhật Phiếu Nhập Kho';
                document.getElementById('stock-in-history-id').value = entryToEdit.id;
                stockInTypeButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.type === entryToEdit.type));
                updateStockInProductList();
                document.getElementById('stock-in-product-select').value = entryToEdit.productId;
                document.getElementById('stock-in-quantity').value = entryToEdit.quantity;
                document.getElementById('stock-in-cost').value = entryToEdit.cost;
            } else {
                document.getElementById('stock-in-modal-title').textContent = 'Phiếu Nhập Kho Mới';
                stockInTypeButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.type === 'material'));
                updateStockInProductList();
            }
            stockInModal.classList.add('visible');
        }

        stockInTypeButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                stockInTypeButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                updateStockInProductList();
            });
        });
        
        stockInForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const historyId = document.getElementById('stock-in-history-id').value;
            const productId = document.getElementById('stock-in-product-select').value;
            const quantity = parseFloat(document.getElementById('stock-in-quantity').value);
            const cost = parseFloat(document.getElementById('stock-in-cost').value);
            const source = document.getElementById('stock-in-source').value; // LẤY NGUỒN QUỸ
            const type = stockInModal.querySelector('.stock-in-type-selector button.active').dataset.type;

            if (!productId || isNaN(quantity) || quantity <= 0 || isNaN(cost) || cost < 0 || !source) { // THÊM KIỂM TRA NGUỒN QUỸ
                showMessage('Vui lòng điền đầy đủ và chính xác thông tin.', 'error'); return;
            }
            let product, productName, newHistoryEntryId = null;
            if (historyId) {
                const oldEntry = stockInHistory.find(h => h.id === historyId);
                if (!oldEntry) { showMessage('Lỗi: Không tìm thấy phiếu nhập cũ.', 'error'); return; }
                let oldProduct = (oldEntry.type === 'material') ? rawMaterials.find(m => m.id === oldEntry.productId) : inventory.find(i => i.id === oldEntry.productId);
                if (oldProduct) oldProduct.quantity = (oldProduct.quantity || 0) - oldEntry.quantity;
            }
            product = (type === 'material') ? rawMaterials.find(m => m.id === productId) : inventory.find(i => i.id === productId);
            if (type === 'material') product.cost_price = cost;
            if (!product) { showMessage('Lỗi: không tìm thấy sản phẩm.', 'error'); return; }
            product.quantity = (product.quantity || 0) + quantity;
            productName = product.name;

            if (historyId) {
                const entryIndex = stockInHistory.findIndex(h => h.id === historyId);
                const now = new Date();
                stockInHistory[entryIndex] = {
                    ...stockInHistory[entryIndex], productId, productName, quantity, cost, type,
                    timestamp: now.toLocaleString('vi-VN') + ' (sửa)', rawTimestamp: now.toISOString()
                };
                await addCrudHistory('edit', `Sửa phiếu nhập kho cho ${productName}`);
            } else {
                const now = new Date();
                newHistoryEntryId = generateUniqueId('hist');
                stockInHistory.push({
                    id: newHistoryEntryId, productId, productName, quantity, cost, type,
                    timestamp: now.toLocaleString('vi-VN'), rawTimestamp: now.toISOString()
                });
                await addCrudHistory('add', `Nhập ${quantity} ${product.unit || 'sản phẩm'} ${productName}`);
            }

            if (!historyId && newHistoryEntryId) {
                // TRUYỀN NGUỒN QUỸ VÀO HÀM TẠO PHIẾU CHI
                await addStockInExpenseToLedger({ 
                    historyId: newHistoryEntryId, 
                    productName: productName, 
                    quantity: quantity, 
                    totalCost: quantity * cost,
                    source: source 
                });
            }
            await saveAllData();
            renderAll();
            stockInModal.classList.remove('visible');
            showMessage(historyId ? 'Cập nhật phiếu nhập thành công!' : 'Nhập kho thành công!');
        });
    
        inventoryTableBody.addEventListener('click', async (e) => {
            const btn = e.target.closest('button'); if(!btn) return;
            const id = btn.dataset.id; const item = inventory.find(i => i.id === id);
            if (btn.classList.contains('edit-btn')) { if(!canEdit) { showMessage('Bạn không có quyền.', 'error'); return; } openItemModal(item); } 
            else if (btn.classList.contains('delete-btn')) { if(!canDelete) { showMessage('Bạn không có quyền.', 'error'); return; }
                if(confirm(`Bạn có chắc muốn xóa "${item.name}"?`)) {
                    inventory = inventory.filter(i => i.id !== id);
                    await addCrudHistory('delete', `Xóa thành phẩm: ${item.name}`);
                    await saveAllData(); renderAll(); showMessage('Xóa thành công!');
                }
            }
        });

        materialsTableBody.addEventListener('click', async (e) => {
            const btn = e.target.closest('button'); if(!btn) return;
            const id = btn.dataset.id; const mat = rawMaterials.find(m => m.id === id);
            if (btn.classList.contains('edit-btn')) { if(!canEdit) { showMessage('Bạn không có quyền.', 'error'); return; } openMaterialModal(mat); } 
            else if (btn.classList.contains('delete-btn')) { if(!canDelete) { showMessage('Bạn không có quyền.', 'error'); return; }
                if(confirm(`Bạn có chắc muốn xóa NVL "${mat.name}"?`)) {
                    rawMaterials = rawMaterials.filter(m => m.id !== id);
                    inventory.forEach(item => { if (item.recipe) item.recipe = item.recipe.filter(r => r.rawMaterialId !== id); });
                    await addCrudHistory('delete', `Xóa NVL: ${mat.name}`);
                    await saveAllData(); renderAll(); showMessage('Xóa thành công!');
                }
            }
        });

        stockInHistoryTableBody.addEventListener('click', async (e) => {
            const btn = e.target.closest('button'); if(!btn) return;
            const id = btn.dataset.id; const historyEntry = stockInHistory.find(h => h.id === id); if(!historyEntry) return;
            if (btn.classList.contains('edit-btn')) { if(!canEdit) { showMessage('Bạn không có quyền.', 'error'); return; } openStockInModal(historyEntry); } 
            else if (btn.classList.contains('delete-btn')) { if(!canDelete) { showMessage('Bạn không có quyền.', 'error'); return; }
                if(confirm(`Bạn có chắc muốn XÓA phiếu nhập kho cho "${historyEntry.productName}"?`)) {
                    const product = (historyEntry.type === 'material') ? rawMaterials.find(m => m.id === historyEntry.productId) : inventory.find(i => i.id === historyEntry.productId);
                    if (product) product.quantity = (product.quantity || 0) - historyEntry.quantity;
                    stockInHistory = stockInHistory.filter(h => h.id !== id);
                    await addCrudHistory('delete', `Xóa phiếu nhập kho: ${historyEntry.productName}`);
                    await saveAllData(); renderAll(); showMessage('Đã xóa phiếu nhập kho thành công!');
                }
            }
        });
    
        // --- KHỞI TẠO ---
        await loadData();
        renderAll();
        document.querySelector('.tab-btn.active').click();
    });