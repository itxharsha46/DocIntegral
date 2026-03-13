// services/authEngine.ts

const API_BASE_URL = 'http://localhost:5000/api/Auth';

export const loginUser = async (username: string, password: string) => {
    try {
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password }),
        });

        if (!response.ok) {
            throw new Error('Invalid credentials');
        }

        const data = await response.json();
        // Save the token to local storage so the browser remembers the user is logged in
        localStorage.setItem('jwt_token', data.token);
        return { success: true };
    } catch (error) {
        console.error("Login Error:", error);
        return { success: false, message: "Login failed. Check credentials." };
    }
};

export const logoutUser = () => {
    localStorage.removeItem('jwt_token');
};

export const getToken = () => {
    return localStorage.getItem('jwt_token');
};