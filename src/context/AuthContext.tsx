import { createContext } from 'react';
import type { Role } from '../types/schema';

export interface AuthUser {
    id: string;
    employeeCode?: string;
    name: string;
    email: string;
    role: Role;
    avatarInitials: string;
    designation?: string;
    department?: string;
}

interface AuthContextType {
    user: AuthUser | null;
    loading: boolean;
    login: (email: string, password: string) => Promise<void>;
    logout: () => void;
    changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
