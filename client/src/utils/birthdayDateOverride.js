const STORAGE_KEY = 'birthday_date_override';
const CHANGE_EVENT = 'synchron:birthday-date-override';

export const getBirthdayDateOverride = () => {
    try {
        const value = localStorage.getItem(STORAGE_KEY);
        return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : null;
    } catch {
        return null;
    }
};

export const setBirthdayDateOverride = (date) => {
    try {
        if (date) localStorage.setItem(STORAGE_KEY, date);
        else localStorage.removeItem(STORAGE_KEY);
    } catch {
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
};

export const onBirthdayDateOverrideChange = (callback) => {
    window.addEventListener(CHANGE_EVENT, callback);
    return () => window.removeEventListener(CHANGE_EVENT, callback);
};
