document.getElementById('login-form').addEventListener('submit', async function(event) {
    event.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const errorMessage = document.getElementById('error-message');
    errorMessage.textContent = ''; // Xóa thông báo lỗi cũ

    try {
        // SỬ DỤNG HÀM TỪ DATASERVICE
        const data = await DataService.login(username, password);

        // Đăng nhập thành công
        sessionStorage.setItem('authToken', data.token);
        sessionStorage.setItem('isLoggedIn', 'true');
        sessionStorage.setItem('userRole', data.user.role);
        sessionStorage.setItem('loggedInUser', data.user.username);

        window.location.href = '/index/index.html'; 

    } catch (error) {
        console.error('Login error:', error);
        // Hiển thị thông báo lỗi từ server nếu có, hoặc một thông báo chung
        errorMessage.textContent = error.message || 'Tên đăng nhập hoặc mật khẩu không đúng!';
    }
});