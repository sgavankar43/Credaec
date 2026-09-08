import { createContext } from 'react';

export interface AuthUser {
    id: string;
    name: string;
    email: string;
    role: 'ADMIN' | 'EMPLOYEE';
    avatarInitials: string;
    designation?: string;
    department?: string;
}

interface AuthContextType {
    user: AuthUser | null;
    login: (email: string, role: 'ADMIN' | 'EMPLOYEE') => Promise<void>;
    logout: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
