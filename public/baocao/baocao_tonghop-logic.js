document.addEventListener('DOMContentLoaded', async () => {
    // === BẢO VỆ TRANG: KIỂM TRA QUYỀN TRUY CẬP ===
    await (async function checkPagePermission() {
        const userRole = sessionStorage.getItem('userRole');
        if (userRole === 'user') {
            try {
                const permissions = await DataService.getPermissions() || {};
                // --- SỬA LỖI TẠI ĐÂY: Kiểm tra đúng quyền 'baocao_tonghop' ---
                const hasAccess = permissions['baocao_tonghop'] && permissions['baocao_tonghop'].access === true;
                if (!hasAccess) {
                    document.body.style.display = 'none';
                    alert('Bạn không có quyền truy cập chức năng này.');
                    window.location.href = '/index/index.html';

                }
            } catch (e) {
                console.error("Lỗi khi kiểm tra quyền truy cập:", e);
                window.location.href = '/index/index.html';

            }
        }
    })();

    // --- THAY ĐỔI MỚI: Lắng nghe tín hiệu cập nhật từ các tab khác ---
    const dataUpdateChannel = new BroadcastChannel('bida_data_update');
    dataUpdateChannel.onmessage = async (event) => {
        if (event.data && event.data.type === 'data-changed') {
            console.log('Nhận được tín hiệu cập nhật dữ liệu từ tab khác cho key:', event.data.key);
            await handleDataUpdate();
        }
    };

    let ALL_DATA;
    // --- THAY ĐỔI MỚI: Tách hàm tải dữ liệu ra riêng ---
    async function loadAllData() {
        try {
            // Xóa cache cục bộ trước khi tải để đảm bảo dữ liệu mới nhất
            DataService.clearCache(); 
            
            ALL_DATA = {
                bills: await DataService.getSavedBills() || [],
                transactions: await DataService.getTransactions() || [],
                stockInHistory: await DataService.getStockInHistory() || [],
                customers: await DataService.getCustomers() || [],
                tiers: await DataService.getMembershipTiers() || [],
                staff: await DataService.getStaffData() || [],
                schedules: await DataService.getSchedules() || {}
            };
            console.log("Dữ liệu báo cáo đã được tải/làm mới.");
        } catch (error) {
            console.error("Lỗi nghiêm trọng khi tải dữ liệu:", error);
            alert("Không thể tải dữ liệu cần thiết cho trang báo cáo. Vui lòng thử lại.");
        }
    }

    // --- THAY ĐỔI MỚI: Hàm xử lý khi có tín hiệu cập nhật ---
    async function handleDataUpdate() {
        const notifier = document.getElementById('update-notifier');
        if (notifier) notifier.classList.add('show');

        await loadAllData(); // Tải lại toàn bộ dữ liệu
        
        // Trigger cập nhật lại tab đang xem
        triggerActiveTabUpdate();

        // Cập nhật lại bộ lọc nhân sự nếu có
        initNhanSuTab();

        setTimeout(() => {
            if (notifier) notifier.classList.remove('show');
        }, 2000); // Ẩn thông báo sau 2 giây
    }


    // === BIẾN TOÀN CỤC VÀ HÀM TIỆN ÍCH ===
    const chartInstances = {};
    const formatCurrency = (amount) => new Intl.NumberFormat('vi-VN').format(Math.round(amount || 0)) + 'đ';
    const formatHours = (ms) => {
        if (!ms || ms <= 0) return '00:00';
        const totalMinutes = Math.floor(ms / 60000);
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
    };
    function parseVietnameseDate(dateString) {
        if (!dateString || typeof dateString !== 'string') return null;
        // Ưu tiên xử lý định dạng ISO 8601 mới (ví dụ: "2025-10-14T09:50:00.000Z")
        const isoDate = new Date(dateString);
        if (!isNaN(isoDate.getTime())) {
            return isoDate;
        }

        // Xử lý định dạng cũ "HH:mm:ss, dd/MM/yyyy" cho dữ liệu đã tồn tại
        const cleanedString = dateString.replace(',', '');
        const parts = cleanedString.split(' ');
        if (parts.length < 2) return null;
        const timeParts = parts[0].split(':');
        const dateParts = parts[1].split('/');
        if (timeParts.length < 2 || dateParts.length < 3) return null;
        const [day, month, year] = dateParts.map(p => parseInt(p, 10));
        const [hours, minutes, seconds] = timeParts.map(p => parseInt(p, 10));
        if ([day, month, year, hours, minutes].some(isNaN)) return null;
        return new Date(year, month - 1, day, hours, minutes, seconds || 0);
    }
    const getProfitClass = (value) => value >= 0 ? 'profit-value' : 'loss-value';

    function drawChart(canvasId, type, data, options = {}) {
        const ctx = document.getElementById(canvasId).getContext('2d');
        if (chartInstances[canvasId]) chartInstances[canvasId].destroy();
        chartInstances[canvasId] = new Chart(ctx, { type, data, options: { responsive: true, maintainAspectRatio: false, ...options } });
    }

    // === CÁC HÀM CẬP NHẬT BÁO CÁO (REFACTORED) ===
    const reportUpdaters = {
        'kinhdoanh-tab': updateKinhDoanhAndSalesReports,
        'khachhang-tab': updateKhachHangReport,
        'nhansu-tab': updateNhanSuReport,
    };

    // --- LOGIC TAB KINH DOANH ---
    let cachedKinhDoanhData = {};

    function initKinhDoanhTab() {
        document.querySelectorAll('#kinhdoanh-tab .inner-tab-btn').forEach(button => {
            button.addEventListener('click', () => {
                document.querySelector('#kinhdoanh-tab .inner-tab-btn.active').classList.remove('active');
                document.querySelector('#kinhdoanh-tab .inner-tab-content.active').classList.remove('active');
                button.classList.add('active');
                document.getElementById(button.dataset.tab).classList.add('active');
            });
        });

        // Gắn listener cho TẤT CẢ các nút sắp xếp một cách tự động
        document.querySelectorAll('#kinhdoanh-tab .header-with-controls .btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const parentControls = e.currentTarget.parentElement;
                parentControls.querySelector('.btn.active')?.classList.remove('active');
                e.currentTarget.classList.add('active');
                updateKinhDoanhAndSalesReports(); // Re-render với lựa chọn sắp xếp mới
            });
        });
    }

    function updateKinhDoanhAndSalesReports() {
        const { startDate, endDate } = getSharedDates();
        if (!startDate || !endDate) return;

        const filteredBills = ALL_DATA.bills.filter(bill => {
            const billDate = new Date(bill.endTime);
            return billDate >= startDate && billDate <= endDate;
        });
        const filteredTransactions = ALL_DATA.transactions.filter(tx => {
            const txDate = parseVietnameseDate(tx.date);
            return txDate && txDate >= startDate && txDate <= endDate;
        });
        const getCostPrice = (productId, billDate) => {
            const productHistory = ALL_DATA.stockInHistory.filter(entry => entry.productId === productId && new Date(entry.rawTimestamp) <= billDate).sort((a, b) => new Date(b.rawTimestamp) - new Date(a.rawTimestamp));
            return productHistory.length > 0 ? productHistory[0].cost : 0;
        };

        // Tính toán dữ liệu một lần và lưu vào cache
        const productReport = {}, tableReport = {}, expenseReport = {}, hourlyReport = Array(24).fill(0).map((_, i) => ({ hour: i, revenue: 0, bills: 0 })), dailyRevenueReport = {};
        
        filteredBills.forEach(bill => {
            const billDate = new Date(bill.endTime);
            const date = billDate.toISOString().split('T')[0];
            const hour = billDate.getHours();

            if (!dailyRevenueReport[date]) dailyRevenueReport[date] = { date: date, revenue: 0, cogs: 0, otherExpenses: 0 };
            dailyRevenueReport[date].revenue += bill.totalAmount;
            
            const allItems = [...(bill.products || [])];
            if (bill.playingCost > 0) allItems.push({ id: 'tien_gio', name: 'Tiền giờ chơi', price: bill.playingCost, quantity: 1, isService: true });
            
            allItems.forEach(item => {
                if (!productReport[item.id]) productReport[item.id] = { id: item.id, name: item.name, quantity: 0, revenue: 0, cogs: 0 };
                const itemRevenue = item.isService ? item.price : item.price * item.quantity;
                const itemCogs = item.isService ? 0 : getCostPrice(item.id, billDate) * item.quantity;
                productReport[item.id].quantity += item.quantity;
                productReport[item.id].revenue += itemRevenue;
                productReport[item.id].cogs += itemCogs;
                dailyRevenueReport[date].cogs += itemCogs;
            });

            if (!tableReport[bill.tableId]) tableReport[bill.tableId] = { name: bill.tableName, totalHours: 0, totalRevenue: 0 };
            tableReport[bill.tableId].totalHours += (bill.endTime || 0) - (bill.startTime || 0);
            tableReport[bill.tableId].totalRevenue += bill.totalAmount;
            
            hourlyReport[hour].revenue += bill.totalAmount;
            hourlyReport[hour].bills++;
        });

       filteredTransactions.filter(tx => tx.type === 'expense').forEach(tx => {
            const txDate = parseVietnameseDate(tx.date);
            const date = txDate.toISOString().split('T')[0];
            if (dailyRevenueReport[date]) dailyRevenueReport[date].otherExpenses += tx.amount;
            const category = tx.category || 'Chưa phân loại';
            expenseReport[category] = (expenseReport[category] || 0) + tx.amount;
        });
        
        cachedKinhDoanhData = {
            productReport: Object.values(productReport),
            tableReport: Object.values(tableReport),
            expenseReport: Object.entries(expenseReport).map(([name, amount]) => ({name, amount})),
            hourlyReport: hourlyReport.filter(h => h.revenue > 0 || h.bills > 0),
            dailyRevenueReport: Object.values(dailyRevenueReport),
            filteredBills,
        };

        // Gọi tất cả các hàm render
        renderAllReports();
    }
    
    // Hàm render tổng hợp
    function renderAllReports() {
        renderDashboardTab();
        renderRevenueReport();
        renderProductsReport();
        renderTablesReport();
        renderExpensesReport();
        renderHourlyReport();
        renderSalesOverviewTab();
        renderTopItemsTab();
        renderPeakHoursTab();
    }
    
    // --- Các hàm render cho từng tab con ---
    
    function renderDashboardTab() {
        const { productReport, expenseReport } = cachedKinhDoanhData;
        const totalRevenue = productReport.reduce((sum, p) => sum + p.revenue, 0);
        const totalCogs = productReport.reduce((sum, p) => sum + p.cogs, 0);
        const grossProfit = totalRevenue - totalCogs;
        const otherExpenses = expenseReport.reduce((sum, p) => sum + p.amount, 0);
        const netProfit = grossProfit - otherExpenses;
        
        document.getElementById('kpi-revenue').textContent = formatCurrency(totalRevenue);
        document.getElementById('kpi-cogs').textContent = formatCurrency(totalCogs);
        document.getElementById('kpi-gross-profit').textContent = formatCurrency(grossProfit);
        document.getElementById('kpi-net-profit').textContent = formatCurrency(netProfit);

        const top5Revenue = [...productReport].filter(p => p.id !== 'tien_gio').sort((a, b) => b.revenue - a.revenue).slice(0, 5);
        const top5Profit = [...productReport].filter(p => p.id !== 'tien_gio').sort((a, b) => (b.revenue - b.cogs) - (a.revenue - a.cogs)).slice(0, 5);
        
        drawChart('top-products-revenue-chart', 'bar', { labels: top5Revenue.map(p => p.name), datasets: [{ label: 'Doanh thu', data: top5Revenue.map(p => p.revenue), backgroundColor: '#1976d2' }] });
        drawChart('top-products-profit-chart', 'bar', { labels: top5Profit.map(p => p.name), datasets: [{ label: 'Lợi nhuận gộp', data: top5Profit.map(p => p.revenue - p.cogs), backgroundColor: '#4caf50' }] });
        drawChart('hourly-revenue-chart', 'line', { labels: Array.from({length: 24}, (_, i) => `${i}h`), datasets: [{ label: 'Doanh thu', data: cachedKinhDoanhData.hourlyReport.reduce((acc,h)=>{acc[h.hour]=h.revenue; return acc;}, Array(24).fill(0)), borderColor: '#0d47a1', tension: 0.1, fill: false }] });
        drawChart('expense-structure-chart', 'pie', { labels: expenseReport.map(e => e.name), datasets: [{ data: expenseReport.map(e => e.amount), backgroundColor: ['#d32f2f', '#ff9800', '#fbc02d', '#4caf50', '#1976d2'] }] });
    }

    function renderRevenueReport() {
        let data = [...cachedKinhDoanhData.dailyRevenueReport].map(d => ({...d, grossProfit: d.revenue - d.cogs, netProfit: d.revenue - d.cogs - d.otherExpenses}));
        const sortBy = document.querySelector('#kd-revenue-tab .btn.active')?.id || 'sort-revenue-by-date';
        
        if (sortBy === 'sort-revenue-by-date') data.sort((a,b) => new Date(b.date) - new Date(a.date));
        else if (sortBy === 'sort-revenue-by-revenue') data.sort((a,b) => b.revenue - a.revenue);
        else if (sortBy === 'sort-revenue-by-netprofit') data.sort((a,b) => b.netProfit - a.netProfit);

        document.getElementById('kd-revenue-table-body').innerHTML = data.length === 0 ? '<tr><td colspan="6" class="text-center">Không có dữ liệu.</td></tr>' : data.map(d => `<tr><td class="font-bold">${new Date(d.date).toLocaleDateString('vi-VN')}</td><td class="text-right">${formatCurrency(d.revenue)}</td><td class="text-right">${formatCurrency(d.cogs)}</td><td class="text-right ${getProfitClass(d.grossProfit)}">${formatCurrency(d.grossProfit)}</td><td class="text-right">${formatCurrency(d.otherExpenses)}</td><td class="text-right ${getProfitClass(d.netProfit)}">${formatCurrency(d.netProfit)}</td></tr>`).join('');
    }

    function renderProductsReport() {
        let data = [...cachedKinhDoanhData.productReport].map(p => ({...p, profit: p.revenue - p.cogs}));
        const sortBy = document.querySelector('#kd-products-tab .btn.active')?.id || 'sort-product-by-revenue';

        if (sortBy === 'sort-product-by-revenue') data.sort((a,b) => b.revenue - a.revenue);
        else if (sortBy === 'sort-product-by-profit') data.sort((a,b) => b.profit - a.profit);
        else if (sortBy === 'sort-product-by-quantity') data.sort((a,b) => b.quantity - a.quantity);
        
        document.getElementById('kd-products-table-body').innerHTML = data.length === 0 ? '<tr><td colspan="5" class="text-center">Không có dữ liệu.</td></tr>' : data.map(d => `<tr><td class="font-bold">${d.name}</td><td class="text-right">${d.quantity || '-'}</td><td class="text-right">${formatCurrency(d.revenue)}</td><td class="text-right">${formatCurrency(d.cogs)}</td><td class="text-right ${getProfitClass(d.profit)}">${formatCurrency(d.profit)}</td></tr>`).join('');
    }

    function renderTablesReport() {
        let data = [...cachedKinhDoanhData.tableReport].map(t => ({...t, avgRevenue: t.totalHours > 0 ? t.totalRevenue / (t.totalHours / 3600000) : 0}));
        const sortBy = document.querySelector('#kd-tables-tab .btn.active')?.id || 'sort-table-by-revenue';

        if (sortBy === 'sort-table-by-revenue') data.sort((a,b) => b.totalRevenue - a.totalRevenue);
        else if (sortBy === 'sort-table-by-hours') data.sort((a,b) => b.totalHours - a.totalHours);
        else if (sortBy === 'sort-table-by-avg') data.sort((a,b) => b.avgRevenue - a.avgRevenue);
        
        document.getElementById('kd-tables-table-body').innerHTML = data.length === 0 ? '<tr><td colspan="4" class="text-center">Không có dữ liệu.</td></tr>' : data.map(d => `<tr><td class="font-bold">${d.name}</td><td class="text-right">${formatHours(d.totalHours)}</td><td class="text-right">${formatCurrency(d.totalRevenue)}</td><td class="text-right font-bold">${formatCurrency(d.avgRevenue)}/giờ</td></tr>`).join('');
    }

    function renderExpensesReport() {
        let data = [...cachedKinhDoanhData.expenseReport];
        const totalExpense = data.reduce((s, a) => s + a.amount, 0);
        const sortBy = document.querySelector('#kd-expenses-tab .btn.active')?.id || 'sort-expense-by-amount';

        if (sortBy === 'sort-expense-by-amount') data.sort((a,b) => b.amount - a.amount);
        else if (sortBy === 'sort-expense-by-name') data.sort((a,b) => a.name.localeCompare(b.name));
        
        document.getElementById('kd-expenses-table-body').innerHTML = data.length === 0 ? '<tr><td colspan="3" class="text-center">Không có dữ liệu.</td></tr>' : data.map(d => `<tr><td class="font-bold">${d.name}</td><td class="text-right loss-value">${formatCurrency(d.amount)}</td><td class="text-right">${(totalExpense > 0 ? (d.amount / totalExpense * 100).toFixed(2) : 0)}%</td></tr>`).join('');
    }

    function renderHourlyReport() {
        let data = [...cachedKinhDoanhData.hourlyReport];
        const sortBy = document.querySelector('#kd-hourly-tab .btn.active')?.id || 'sort-hourly-by-revenue';
        
        if (sortBy === 'sort-hourly-by-revenue') data.sort((a,b) => b.revenue - a.revenue);
        else if (sortBy === 'sort-hourly-by-hour') data.sort((a,b) => a.hour - b.hour);
        
        document.getElementById('kd-hourly-table-body').innerHTML = data.length === 0 ? '<tr><td colspan="2" class="text-center">Không có dữ liệu.</td></tr>' : data.map(d => `<tr><td class="font-bold">${d.hour}:00 - ${d.hour+1}:00</td><td class="text-right">${formatCurrency(d.revenue)}</td></tr>`).join('');
    }

    function renderSalesOverviewTab() {
        const { filteredBills, productReport } = cachedKinhDoanhData;
        const totalProfit = productReport.reduce((s, i) => s + (i.revenue - i.cogs), 0);
        
        document.getElementById('total-revenue').textContent = formatCurrency(filteredBills.reduce((s, b) => s + b.totalAmount, 0));
        document.getElementById('total-profit').textContent = formatCurrency(totalProfit);
        document.getElementById('total-bills').textContent = filteredBills.length;
        document.getElementById('total-items-sold').textContent = productReport.filter(p => p.id !== 'tien_gio').reduce((s, i) => s + i.quantity, 0);

        let data = [...productReport].map(p => ({...p, profit: p.revenue - p.cogs})).sort((a, b) => b.revenue - a.revenue);
        document.getElementById('sales-summary-table-body').innerHTML = data.length === 0 ? `<tr><td colspan="5" class="text-center">Không có dữ liệu.</td></tr>` : data.map((item, index) => `<tr><td class="font-bold">#${index + 1}</td> <td class="font-bold">${item.name}</td> <td class="text-right">${item.quantity || '-'}</td> <td class="text-right">${formatCurrency(item.revenue)}</td> <td class="text-right ${getProfitClass(item.profit)}">${formatCurrency(item.profit)}</td></tr>`).join('');
        
        const topItems = data.slice(0, 5);
        const otherRevenue = data.slice(5).reduce((acc, item) => acc + item.revenue, 0);
        const labels = topItems.map(item => item.name);
        const revenueData = topItems.map(item => item.revenue);
        if (otherRevenue > 0) { labels.push('Khác'); revenueData.push(otherRevenue); }
        drawChart('salesChart', 'doughnut', { labels, datasets: [{ data: revenueData, backgroundColor: ['#0d47a1', '#1976d2', '#42a5f5', '#90caf9', '#e3f2fd', '#bbdefb'] }] }, { plugins: { legend: { position: 'top' } } });
    }

    function renderTopItemsTab() {
        let data = [...cachedKinhDoanhData.productReport].map(p => ({...p, profit: p.revenue - p.cogs}));
        const sortBy = document.querySelector('#bh-top-items-tab .btn.active')?.id || 'sort-top-items-by-quantity';

        if (sortBy === 'sort-top-items-by-revenue') data.sort((a, b) => b.revenue - a.revenue);
        else if (sortBy === 'sort-top-items-by-profit') data.sort((a,b) => b.profit - a.profit);
        else data.sort((a, b) => b.quantity - a.quantity);
        
        document.getElementById('top-items-table-body').innerHTML = data.length === 0 ? `<tr><td colspan="5" class="text-center">Không có dữ liệu.</td></tr>` : data.map((item, index) => `<tr> <td class="font-bold">#${index + 1}</td> <td class="font-bold">${item.name}</td> <td class="text-right">${item.quantity || '-'}</td> <td class="text-right">${formatCurrency(item.revenue)}</td> <td class="text-right ${getProfitClass(item.profit)}">${formatCurrency(item.profit)}</td> </tr>`).join('');
    }

    function renderPeakHoursTab() {
        let data = [...cachedKinhDoanhData.hourlyReport];
        const sortBy = document.querySelector('#bh-peak-hours-tab .btn.active')?.id || 'sort-peak-by-revenue';
        
        if (sortBy === 'sort-peak-by-revenue') data.sort((a,b) => b.revenue - a.revenue);
        else if (sortBy === 'sort-peak-by-bills') data.sort((a,b) => b.bills - a.bills);
        else if (sortBy === 'sort-peak-by-hour') data.sort((a,b) => a.hour - b.hour);

        document.getElementById('peak-hours-table-body').innerHTML = data.map(d => `<tr> <td class="font-bold">${String(d.hour).padStart(2, '0')}:00 - ${String(d.hour).padStart(2, '0')}:59</td> <td class="text-right">${d.bills}</td> <td class="text-right">${formatCurrency(d.revenue)}</td> </tr>`).join('') || `<tr><td colspan="3" class="text-center">Không có dữ liệu.</td></tr>`;
        
        const chartData = Array.from({ length: 24 }, (_, i) => ({ hour: i, revenue: 0 }));
        cachedKinhDoanhData.hourlyReport.forEach(h => { chartData[h.hour].revenue = h.revenue; });
        drawChart('peak-hours-chart', 'bar', { labels: chartData.map(d => `${d.hour}h`), datasets: [{ label: 'Doanh thu', data: chartData.map(d => d.revenue), backgroundColor: 'rgba(25, 118, 210, 0.6)' }] }, { scales: { y: { beginAtZero: true } }, plugins: { tooltip: { callbacks: { label: c => formatCurrency(c.raw) } } } });
    }
    
    // --- LOGIC TAB KHÁCH HÀNG (GIỮ NGUYÊN) ---
    function initKhachHangTab() { /* No extra init needed */ }
    function updateKhachHangReport() {
        const { startDate, endDate } = getSharedDates();
        if (!startDate || !endDate) return;

        const inactiveDate = new Date();
        inactiveDate.setMonth(new Date().getMonth() - 3);

        let customerStats = {};
        ALL_DATA.customers.forEach(c => { customerStats[c.id] = { ...c, totalSpentPeriod: 0, visitCountPeriod: 0, lastVisit: null }; });
        ALL_DATA.bills.forEach(bill => {
            if (bill.customerId && customerStats[bill.customerId]) {
                const billDate = new Date(bill.endTime);
                if (!customerStats[bill.customerId].lastVisit || billDate > customerStats[bill.customerId].lastVisit) customerStats[bill.customerId].lastVisit = billDate;
                if (billDate >= startDate && billDate <= endDate) {
                    customerStats[bill.customerId].totalSpentPeriod += bill.totalAmount;
                    customerStats[bill.customerId].visitCountPeriod++;
                }
            }
        });

        const newCustomersCount = (ALL_DATA.customers || []).filter(c => {
            const joinDate = c.joinDate ? new Date(c.joinDate) : null;
            return joinDate && joinDate >= startDate && joinDate <= endDate;
        }).length;
        const hibernatingCustomersCount = Object.values(customerStats).filter(c => c.lastVisit && c.lastVisit < inactiveDate).length;
        
        const tierMap = [{ id: 'default', name: 'Thường' }, ...ALL_DATA.tiers].reduce((map, tier) => ({...map, [tier.id]: { name: tier.name, count: 0 }}), {});
        ALL_DATA.customers.forEach(c => { const tierId = c.membershipTierId || 'default'; if (tierMap[tierId]) tierMap[tierId].count++; });

        document.getElementById('total-customers').textContent = ALL_DATA.customers.length;
        document.getElementById('new-customers').textContent = newCustomersCount;
        document.getElementById('hibernating-customers').textContent = hibernatingCustomersCount;
        
        drawChart('tierChart', 'pie', { labels: Object.values(tierMap).map(t => t.name), datasets: [{ data: Object.values(tierMap).map(t => t.count), backgroundColor: ['#1976d2', '#42a5f5', '#90caf9', '#e3f2fd', '#ffca28'] }] }, { plugins: { legend: { position: 'top' }, tooltip: { callbacks: { label: (c) => `${c.label}: ${c.raw} khách hàng` }}}});

        const customerArray = Object.values(customerStats);
        const topSpending = [...customerArray].filter(c => c.totalSpentPeriod > 0).sort((a,b) => b.totalSpentPeriod - a.totalSpentPeriod).slice(0, 10);
        const topVisits = [...customerArray].filter(c => c.visitCountPeriod > 0).sort((a,b) => b.visitCountPeriod - a.visitCountPeriod).slice(0, 10);
        
        document.getElementById('top-spending-table').innerHTML = topSpending.map((c, i) => `<tr><td class="rank">${i+1}</td><td>${c.name}</td><td><strong>${formatCurrency(c.totalSpentPeriod)}</strong></td></tr>`).join('') || `<tr><td colspan="3" class="text-center">Không có dữ liệu</td></tr>`;
        document.getElementById('top-visits-table').innerHTML = topVisits.map((c, i) => `<tr><td class="rank">${i+1}</td><td>${c.name}</td><td><strong>${c.visitCountPeriod || 0} lượt</strong></td></tr>`).join('') || `<tr><td colspan="3" class="text-center">Không có dữ liệu</td></tr>`;
    }

    // --- LOGIC TAB NHÂN SỰ (GIỮ NGUYÊN) ---
    function initNhanSuTab() {
        const select = document.getElementById('employeeFilter');
        // Xóa các option cũ trước khi thêm mới
        select.innerHTML = '<option value="all">Tất cả nhân viên</option>';
        (ALL_DATA.staff || []).forEach(emp => {
            const option = document.createElement('option');
            option.value = emp.id;
            option.textContent = `${emp.name} (ID: ${emp.id})`;
            select.appendChild(option);
        });
        // Chỉ gán listener một lần
        if (!document.getElementById('applyFilterBtn')._listenerAttached) {
             document.getElementById('applyFilterBtn').addEventListener('click', updateNhanSuReport);
             document.getElementById('applyFilterBtn')._listenerAttached = true;
        }
    }
    function updateNhanSuReport() {
        const { startDate, endDate } = getSharedDates();
        if (!startDate || !endDate) return;

        const selectedEmployeeId = document.getElementById('employeeFilter').value;
        const filteredStaff = selectedEmployeeId === 'all' ? ALL_DATA.staff : ALL_DATA.staff.filter(emp => emp.id == selectedEmployeeId);

        const reportData = filteredStaff.map(employee => {
            let totalHours = 0, lateCount = 0, absentCount = 0, shiftCount = 0;
            const employeeSchedules = ALL_DATA.schedules[employee.id] || {};
            for (const dateKey in employeeSchedules) {
                const scheduleDate = new Date(dateKey);
                if (scheduleDate >= startDate && scheduleDate <= endDate) {
                    employeeSchedules[dateKey].forEach(shift => {
                        if (shift.totalHours) totalHours += parseFloat(shift.totalHours);
                        if (shift.status === 'late') lateCount++;
                        if (shift.status === 'absent') absentCount++;
                        if (shift.status === 'present' || shift.status === 'late') shiftCount++;
                    });
                }
            }
            return { ...employee, totalHours, lateCount, absentCount, shiftCount };
        });

        document.getElementById('totalHoursValue').textContent = reportData.reduce((s, e) => s + e.totalHours, 0).toFixed(2);
        document.getElementById('totalLateValue').textContent = reportData.reduce((s, e) => s + e.lateCount, 0);
        document.getElementById('totalAbsentValue').textContent = reportData.reduce((s, e) => s + e.absentCount, 0);
        document.getElementById('activeEmployeesValue').textContent = reportData.filter(e => e.shiftCount > 0).length;

        document.querySelector('#attendanceReportTable tbody').innerHTML = reportData.length === 0 ? `<tr><td colspan="6" class="text-center">Không có dữ liệu.</td></tr>` :
            reportData.map(emp => `<tr><td>${emp.id}</td><td>${emp.name}</td><td>${emp.shiftCount}</td><td>${emp.totalHours.toFixed(2)}</td><td>${emp.lateCount}</td><td>${emp.absentCount}</td></tr>`).join('');
        
        drawChart('workHoursChart', 'bar', { labels: reportData.map(e => e.name), datasets: [{ label: 'Tổng giờ làm', data: reportData.map(e => e.totalHours), backgroundColor: 'rgba(13, 71, 161, 0.7)' }] }, { scales: { y: { beginAtZero: true } }, plugins: { tooltip: { callbacks: { label: c => `${c.raw.toFixed(2)} giờ` }}}});
        
        const positionCounts = (ALL_DATA.staff || []).reduce((acc, emp) => { acc[emp.position] = (acc[emp.position] || 0) + 1; return acc; }, {});
        drawChart('positionDistributionChart', 'pie', { labels: Object.keys(positionCounts), datasets: [{ data: Object.values(positionCounts), backgroundColor: ['#0d47a1', '#1976d2', '#42a5f5', '#90caf9'] }] }, { plugins: { tooltip: { callbacks: { label: c => `${c.label}: ${c.raw}` }}}});
    }

    // === KHỞI TẠO TOÀN BỘ TRANG (REFACTORED) ===
    function getSharedDates() {
        const startDateInput = document.getElementById('shared-start-date');
        const endDateInput = document.getElementById('shared-end-date');
        if (!startDateInput.value || !endDateInput.value) return {};

        const startDate = new Date(startDateInput.value);
        startDate.setHours(0, 0, 0, 0);
        const endDate = new Date(endDateInput.value);
        endDate.setHours(23, 59, 59, 999);
        
        return (startDate > endDate) ? {} : { startDate, endDate };
    }
    
    function triggerActiveTabUpdate() {
        const activeTabId = document.querySelector('.main-tab-content.active')?.id;
        if (activeTabId && reportUpdaters[activeTabId]) {
            reportUpdaters[activeTabId]();
        }
    }

    async function initializePage() {
        await loadAllData(); // Tải dữ liệu lần đầu

        initKinhDoanhTab();
        initNhanSuTab();
        initKhachHangTab();

        const startDateInput = document.getElementById('shared-start-date');
        const endDateInput = document.getElementById('shared-end-date');

        document.querySelectorAll('.main-tab-btn').forEach(button => {
            button.addEventListener('click', () => {
                document.querySelector('.main-tab-btn.active')?.classList.remove('active');
                document.querySelector('.main-tab-content.active')?.classList.remove('active');
                button.classList.add('active');
                document.getElementById(button.dataset.tab).classList.add('active');
                triggerActiveTabUpdate();
            });
        });

        startDateInput.addEventListener('change', triggerActiveTabUpdate);
        endDateInput.addEventListener('change', triggerActiveTabUpdate);
        
        document.querySelectorAll('.quick-filter-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelector('.quick-filter-btn.active')?.classList.remove('active');
                e.currentTarget.classList.add('active');

                const range = e.currentTarget.dataset.range;
                const today = new Date();
                let start = new Date(), end = new Date();
                
                switch(range) {
                    case 'today': break;
                    case 'yesterday': start.setDate(today.getDate() - 1); end.setDate(today.getDate() - 1); break;
                    case 'last7days': start.setDate(today.getDate() - 6); break;
                    case 'this_month': start = new Date(today.getFullYear(), today.getMonth(), 1); break;
                    case 'lastmonth': start = new Date(today.getFullYear(), today.getMonth() - 1, 1); end = new Date(today.getFullYear(), today.getMonth(), 0); break;
                    case 'last_3_months': start = new Date(today.getFullYear(), today.getMonth() - 2, 1); break;
                    case 'all': start = new Date('2020-01-01'); break;
                }
                
                startDateInput.valueAsDate = start;
                endDateInput.valueAsDate = end;
                
                startDateInput.dispatchEvent(new Event('change', { bubbles: true }));
            });
        });

        // Kích hoạt bộ lọc mặc định để tải dữ liệu lần đầu
        setTimeout(() => {
            document.querySelector('.quick-filter-btn.active')?.click();
        }, 100);
    }

    initializePage();
});