     // THAY ĐỔI: Chuyển toàn bộ logic vào hàm async
        document.addEventListener('DOMContentLoaded', async () => {
            const billDetailContent = document.getElementById('bill-detail-content');
            const messageElement = document.getElementById('message');
    
            function formatCurrency(amount) {
                const exactAmount = Math.round(amount || 0);
                return new Intl.NumberFormat('vi-VN').format(exactAmount);
            }
    
            function getPlayingTime(startTime, endTime) {
                const elapsedMilliseconds = endTime - startTime;
                if (isNaN(elapsedMilliseconds) || elapsedMilliseconds < 0) return '00:00:00';
                const totalSeconds = Math.floor(elapsedMilliseconds / 1000);
                const hours = Math.floor(totalSeconds / 3600);
                const minutes = Math.floor((totalSeconds % 3600) / 60);
                const seconds = totalSeconds % 60;
                return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
            }
            const urlParams = new URLSearchParams(window.location.search);
            const billId = urlParams.get('id');
    
            if (billId) {
                // THAY ĐỔI: Lấy dữ liệu từ DataService thay vì localStorage
                const savedBills = await DataService.getSavedBills();
                
                if (savedBills && savedBills.length > 0) {
                    const bill = savedBills.find(b => b.id === billId);
    
                    if (bill) {
                        messageElement.style.display = 'none';
    
                        const productsList = bill.products.map(p => `
                            <tr>
                                <td>${p.name}</td>
                                <td>${p.quantity}</td>
                                <td style="text-align: right;">${formatCurrency(p.price)}</td>
                                <td class="item-total">${formatCurrency(p.price * p.quantity)}</td>
                            </tr>`).join('');
                        
                        let adjustmentsListHTML = '';
                        if (bill.adjustmentDetails && bill.adjustmentDetails.length > 0) {
                            adjustmentsListHTML = bill.adjustmentDetails.map(adj => {
                                const amountColor = adj.calculatedAmount < 0 ? '#d32f2f' : '#388e3c';
                                let detailText = adj.description;
                                if (adj.method === 'percentage') {
                                    detailText += ` (${adj.value}%)`;
                                }
                                return `<p class="bill-info-row">
                                            <span>${detailText}</span>
                                            <span style="font-weight: 600; color: ${amountColor};">${formatCurrency(adj.calculatedAmount)}đ</span>
                                        </p>`;
                            }).join('');
                        } else {
                            adjustmentsListHTML = '<p style="color: #888; font-size: 14px; text-align: center;">Không có</p>';
                        }
    
                        const adjustmentsTotal = (bill.adjustmentDetails || []).reduce((sum, adj) => sum + adj.calculatedAmount, 0);
    
                        billDetailContent.innerHTML = `
                            <div class="bill-detail-header">
                                <h1>CHI TIẾT HÓA ĐƠN</h1>
                                <p>Ngày thanh toán: ${new Date(bill.endTime).toLocaleString('vi-VN')}</p>
                            </div>
                            <div class="bill-info">
                                <div class="bill-info-row"><span>Mã hóa đơn:</span><span>${bill.id}</span></div>
                                <div class="bill-info-row"><span>Bàn:</span><span>${bill.tableName}</span></div>
                                <div class="bill-info-row"><span>Thời gian chơi:</span><span>${getPlayingTime(bill.startTime, bill.endTime)}</span></div>
                            </div>
                            <h4 style="color: var(--primary-color); margin-top: 30px; border-bottom: 1px solid #eee; padding-bottom: 5px;">Dịch vụ đã sử dụng</h4>
                            <table class="bill-items-table">
                                <thead>
                                    <tr>
                                        <th>Món</th><th>SL</th><th style="text-align: right;">Đơn giá</th><th class="item-total">Tổng</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td>Tiền giờ</td><td>-</td><td style="text-align: right;">-</td><td class="item-total">${formatCurrency(bill.playingCost)}</td>
                                    </tr>
                                    ${productsList}
                                </tbody>
                            </table>
                            <h4 style="color: var(--primary-color); margin-top: 30px; border-bottom: 1px solid #eee; padding-bottom: 5px;">Giảm trừ / Phụ thu</h4>
                            <div class="bill-info" style="gap: 5px;">${adjustmentsListHTML}</div>
                            <div class="bill-summary">
                                <p><span>Tiền giờ (trước điều chỉnh):</span><span>${formatCurrency(bill.playingCost)}đ</span></p>
                                <p><span>Tiền dịch vụ:</span><span>${formatCurrency(bill.productsCost)}đ</span></p>
                                ${adjustmentsTotal !== 0 ? `<p><span>Tổng Giảm trừ/Phụ thu:</span><span style="font-weight: 600; color: ${adjustmentsTotal < 0 ? '#d32f2f' : '#388e3c'};">${formatCurrency(adjustmentsTotal)}đ</span></p>` : ''}
                                <p class="total"><span>TỔNG CỘNG:</span><span>${formatCurrency(bill.totalAmount)}đ</span></p>
                            </div>
                        `;
                    } else {
                        billDetailContent.innerHTML = `<p id="message">Không tìm thấy hóa đơn này.</p>`;
                    }
                } else {
                    billDetailContent.innerHTML = `<p id="message">Không có hóa đơn nào được lưu.</p>`;
                }
            } else {
                billDetailContent.innerHTML = `<p id="message">Vui lòng chọn một hóa đơn để xem.</p>`;
            }
        });  