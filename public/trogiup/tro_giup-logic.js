 document.addEventListener('DOMContentLoaded', async () => {
        const helpContainer = document.getElementById('dynamic-help-content');
        
        async function renderHelpContent() {
            // Dữ liệu mặc định nếu trong DB chưa có gì
            const defaultHelpContent = [
                { title: 'Giới thiệu', content: '<p>Chào mừng bạn đến với phần mềm quản lý quán Bi-a OXU. Đây là hệ thống giúp bạn quản lý toàn diện từ bàn chơi, khách hàng, kho hàng đến báo cáo doanh thu.</p>' },
                { title: 'Hướng dẫn Quản lý bàn', content: '<ul><li>Để bắt đầu, hãy vào mục <strong>Quản lý bàn</strong> từ thanh điều hướng.</li><li>Nhấn vào một bàn đang ở trạng thái "Trống" để bắt đầu tính giờ và gọi món.</li><li>Sau khi khách thanh toán, nhấn vào nút "Thanh toán" để lưu hóa đơn và chuyển bàn về trạng thái trống.</li></ul>' },
                { title: 'Hướng dẫn xem Báo cáo', content: '<p>Truy cập mục <strong>Báo cáo</strong> để xem các phân tích chi tiết về doanh thu, lợi nhuận, sản phẩm bán chạy và hiệu suất nhân viên theo từng khoảng thời gian.</p>'}
            ];

            let contentData;
            try {
                contentData = await DataService.getHelpContent();
            } catch (error) {
                console.error("Không thể tải nội dung trợ giúp từ DataService, sử dụng dữ liệu mặc định.", error);
            }
            
            // Nếu không có dữ liệu trong DB hoặc có lỗi, sử dụng dữ liệu mặc định
            if (!contentData || contentData.length === 0) {
                contentData = defaultHelpContent;
            }

            const accordionWrapper = document.createElement('div');
            accordionWrapper.className = 'help-accordion';

            contentData.forEach(item => {
                const itemDiv = document.createElement('div');
                itemDiv.className = 'accordion-item';

                itemDiv.innerHTML = `
                    <button class="accordion-header">
                        <span>${item.title}</span>
                        <i class="fa-solid fa-chevron-down toggle-icon"></i>
                    </button>
                    <div class="accordion-content">
                        <div class="content-inner">${item.content}</div>
                    </div>
                `;
                accordionWrapper.appendChild(itemDiv);
            });

            helpContainer.innerHTML = '';
            helpContainer.appendChild(accordionWrapper);

            // Thêm sự kiện click cho các header để mở/đóng accordion
            accordionWrapper.querySelectorAll('.accordion-header').forEach(header => {
                header.addEventListener('click', () => {
                    const item = header.parentElement;
                    const allItems = accordionWrapper.querySelectorAll('.accordion-item');
                    
                    // Đóng tất cả các item khác
                    allItems.forEach(el => {
                        if (el !== item && el.classList.contains('active')) {
                            el.classList.remove('active');
                            el.querySelector('.accordion-content').style.maxHeight = '0px';
                        }
                    });

                    // Mở hoặc đóng item hiện tại
                    item.classList.toggle('active');
                    const content = header.nextElementSibling;
                    if (item.classList.contains('active')) {
                        content.style.maxHeight = content.scrollHeight + 40 + 'px'; // Thêm padding để tránh bị cắt
                    } else {
                        content.style.maxHeight = '0px';
                    }
                });
            });
        }

        // Gọi hàm để tải và hiển thị nội dung
        await renderHelpContent();
    });