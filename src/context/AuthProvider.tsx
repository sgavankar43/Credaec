import React, { useState, useEffect } from 'react';
import { mockBackend } from '../services/mockBackend';
import { AuthContext, type AuthUser } from './AuthContext';

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<AuthUser | null>(null);

    // Persist login (Mock) — auto-login as default admin if no session exists
    useEffect(() => {
        const storedUser = localStorage.getItem('credence_user');
        if (storedUser) {
            setUser(JSON.parse(storedUser));
        } else {
            const users = mockBackend.getUsers();
            const defaultAdmin = users.find(u => u.email.toLowerCase() === 'dhiraj@credaec.in');
            if (defaultAdmin) {
                const authUser: AuthUser = {
                    id: defaultAdmin.id,
                    name: defaultAdmin.name,
                    email: defaultAdmin.email,
                    role: defaultAdmin.role,
                    avatarInitials: defaultAdmin.avatarInitials,
                    designation: defaultAdmin.designation,
                    department: defaultAdmin.department
                };
                setUser(authUser);
                localStorage.setItem('credence_user', JSON.stringify(authUser));
            }
        }
    }, []);

    const login = async (email: string, role: 'ADMIN' | 'EMPLOYEE') => {
        // Find user in mock backend
        const users = mockBackend.getUsers();
        const foundUser = users.find(u => u.email.toLowerCase() === email.toLowerCase() && u.role === role);

        if (foundUser) {
            const authUser: AuthUser = {
                id: foundUser.id,
                name: foundUser.name,
                email: foundUser.email,
                role: foundUser.role,
                avatarInitials: foundUser.avatarInitials,
                designation: foundUser.designation,
                department: foundUser.department
            };
            setUser(authUser);
            localStorage.setItem('credence_user', JSON.stringify(authUser));
        } else {
            throw new Error('Invalid credentials or role');
        }
    };

    const logout = () => {
        setUser(null);
        localStorage.removeItem('credence_user');
    };

    return (
        <AuthContext.Provider value={{ user, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};
