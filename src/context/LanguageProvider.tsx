import React, { useCallback, useMemo, useState } from 'react';
import { LanguageContext, type Language } from './LanguageContext';

const TRANSLATIONS: Record<Language, Record<string, string>> = {
    'English (US)': {},
    'Spanish': {
        'My Profile': 'Mi Perfil',
        'Preferences': 'Preferencias',
        'Sign out': 'Cerrar sesión',
        'Search projects, employees...': 'Buscar proyectos, empleados...',
        'My Dashboard': 'Mi Panel',
        'Live Timer': 'Temporizador',
        'Timesheet': 'Hoja de horas',
        'My Projects': 'Mis Proyectos',
        'My Reports': 'Mis Informes'
    },
    'French': {
        'My Profile': 'Mon Profil',
        'Preferences': 'Préférences',
        'Sign out': 'Se déconnecter',
        'Search projects, employees...': 'Rechercher des projets...',
        'My Dashboard': 'Mon Tableau de bord',
        'Live Timer': 'Minuteur',
        'Timesheet': 'Feuille de temps',
        'My Projects': 'Mes Projets',
        'My Reports': 'Mes Rapports'
    },
    'German': {
        'My Profile': 'Mein Profil',
        'Preferences': 'Einstellungen',
        'Sign out': 'Abmelden',
        'Search projects, employees...': 'Projekte suchen...',
        'My Dashboard': 'Mein Dashboard',
        'Live Timer': 'Timer',
        'Timesheet': 'Zeiterfassung',
        'My Projects': 'Meine Projekte',
        'My Reports': 'Meine Berichte'
    }
};

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [language, setLanguageState] = useState<Language>(() => {
        return (localStorage.getItem('credence_language') as Language) || 'English (US)';
    });

    const setLanguage = useCallback((lang: Language) => {
        setLanguageState(lang);
        localStorage.setItem('credence_language', lang);
    }, []);

    const t = useCallback((_key: string, defaultText: string) => {
        return TRANSLATIONS[language]?.[defaultText] || defaultText;
    }, [language]);

    const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
};
