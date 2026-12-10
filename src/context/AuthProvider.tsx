import React, { useState, useEffect, useCallback } from 'react';
import { authService } from '../services/authService';
import { clearTokens } from '../services/apiClient';
import { AuthContext, type AuthUser } from './AuthContext';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const token = localStorage.getItem('credence_token');
        if (token) {
            authService.getMe()
                .then(me => {
                    const authUser: AuthUser = {
                        id: me.id,
                        employeeCode: me.employeeCode,
                        name: me.name,
                        email: me.email,
                        role: me.role,
                        avatarInitials: me.avatarInitials,
                        designation: me.designation,
                        department: me.department,
                    };
                    setUser(authUser);
                    localStorage.setItem('credence_user', JSON.stringify(authUser));
                })
                .catch(() => {
                    clearTokens();
                    localStorage.removeItem('credence_user');
                })
                .finally(() => setLoading(false));
        } else {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const handleLogout = () => {
            setUser(null);
            localStorage.removeItem('credence_user');
        };
        window.addEventListener('auth:logout', handleLogout);
        return () => window.removeEventListener('auth:logout', handleLogout);
    }, []);

    const login = async (email: string, password: string) => {
        const authUser = await authService.login(email, password);
        setUser(authUser);
        localStorage.setItem('credence_user', JSON.stringify(authUser));
    };

    const logout = useCallback(async () => {
        await authService.logout();
        setUser(null);
        localStorage.removeItem('credence_user');
    }, []);

    const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
        await authService.changePassword(currentPassword, newPassword);
    }, []);

    return (
        <AuthContext.Provider value={{ user, loading, login, logout, changePassword }}>
            {children}
        </AuthContext.Provider>
    );
};
