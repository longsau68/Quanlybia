document.addEventListener('DOMContentLoaded', () => {
    // --- SỬA LỖI Ở ĐÂY ---
    // Toàn bộ logic được di chuyển vào trong sự kiện DOMContentLoaded
    // để đảm bảo DataService đã được tải và sẵn sàng.

    const registerForm = document.getElementById('register-form');
    if (!registerForm) return; // Thoát nếu không tìm thấy form

    registerForm.addEventListener('submit', async function(event) {
        event.preventDefault();
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        const confirmPasswordInput = document.getElementById('confirm-password');
        const messageBox = document.getElementById('message-box');

        const username = usernameInput.value.trim();
        const password = passwordInput.value;
        const confirmPassword = confirmPasswordInput.value;
        
        messageBox.style.display = 'block';

        // --- VALIDATION (Giữ nguyên) ---
        if (!username || !password) {
            messageBox.className = 'message error';
            messageBox.textContent = 'Vui lòng điền đầy đủ thông tin.';
            return;
        }
        if (password !== confirmPassword) {
            messageBox.className = 'message error';
            messageBox.textContent = 'Mật khẩu xác nhận không khớp.';
            return;
        }

        try {
            // --- SỬA LỖI: SỬ DỤNG DATASERVICE ---
            // Gọi hàm register từ DataService thay vì gọi fetch trực tiếp.
            // Điều này giúp mã nguồn nhất quán và dễ bảo trì.
            const result = await DataService.register(username, password);

            // Đăng ký thành công
            messageBox.className = 'message success';
            messageBox.textContent = 'Đăng ký thành công! Bạn sẽ được chuyển đến trang đăng nhập sau 3 giây.';
            setTimeout(() => {
                window.location.href = '../login/login.html';
            }, 3000);

        } catch (error) {
            // Xử lý lỗi từ DataService (ví dụ: username đã tồn tại)
            console.error('Registration error:', error);
            messageBox.className = 'message error';
            // Lấy thông điệp lỗi từ đối tượng Error
            const errorMessage = error.message || 'Đã có lỗi xảy ra.';
            if (errorMessage.includes('UNIQUE constraint failed')) {
                messageBox.textContent = 'Tên đăng nhập này đã tồn tại.';
            } else {
                messageBox.textContent = errorMessage;
            }
        }
    });
});