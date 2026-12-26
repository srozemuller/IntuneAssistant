// The settings of one app assignment, as GET v1/assignments/apps returns them per row.
export interface AppAssignmentSettingItem {
    name: string;
    value: string;
}

export interface AppAssignmentSettings {
    settingsType: string;
    summary: string;
    hasNonDefaultSettings: boolean;
    deadline: string | null;
    restart: string | null;
    notifications: string | null;
    deliveryOptimization: string | null;
    items: AppAssignmentSettingItem[];
}

/** What "Default" stands for on a row, by the kind of app. */
export interface AppAssignmentDefaultSettings {
    deadline: string;
    restart: string;
    notifications: string;
    deliveryOptimization: string;
    items: AppAssignmentSettingItem[];
}
