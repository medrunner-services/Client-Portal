import type { HttpModels, MissionStatus } from "@medrunner/api-sdk";

export enum MessageNotification {
    ALL,
    PING,
    OFF,
}

export enum AlertColors {
    RED = "red",
    GREEN = "green",
    BLUE = "blue",
    YELLOW = "yellow",
}

export interface SyncedSettings {
    presenceEnabled: boolean;
    hideEmergencyRulesModal: boolean;
    globalNotifications: boolean;
    emergencyUpdateNotification: boolean;
    customSoundNotification: boolean;
    chatMessageNotification: MessageNotification;
    globalAnalytics: boolean;
    selectedLanguage: string;
    lastConfirmedWarningId: string;
    hour12FormatingPreference?: boolean;
    dateFormatingPreference: DateFormatingSetting;
    shortDateFormatPreference: boolean;
}

export enum WSState {
    HEALTHY,
    RECONNECTING,
    DISCONNECTED,
}

export enum LocalStorageItems {
    ACCESS_TOKEN_EXPIRATION = "accessTokenExpiration",
    REFRESH_TOKEN_EXPIRATION = "refreshTokenExpiration",
    DARK_MODE = "darkMode",
    IS_DISCORD_OPEN_WEB = "isDiscordOpenWeb",
    SELECTED_PAGE_SIZE = "selectedPageSize",
    IS_DEBUG_LOGGER_ENABLED = "isDebugLoggerEnabled",
    LOGIN_ANIMATION = "loginAnimation",
    LOGIN_ANIMATION_GLOW_SIZE = "loginAnimationGlowSize",
    LOGIN_ANIMATION_STAR_SIZE = "loginAnimationStarSize",
    LOGIN_ANIMATION_SPEED = "loginAnimationSpeed",
}

export type AlertIcons = "info" | "warning";

export interface WebSocketMessage {
    id: string;
}

export interface EchartLoadingOptions {
    text?: string;
    textColor?: string;
    fontSize?: number | string;
    fontWeight?: number | string;
    fontStyle?: string;
    fontFamily?: string;
    maskColor?: string;
    showSpinner?: boolean;
    color?: string;
    spinnerRadius?: number;
    lineWidth?: number;
    zlevel?: number;
}

export interface GlobalSelectOption {
    value: string | number | boolean | undefined;
    label?: string;
    hidden?: boolean;
    disabled?: boolean;
}

export enum DateFormatingSetting {
    AUTO,
    DMY,
    YMD,
    MDY,
}

export interface LocalChatMessage extends HttpModels.ChatMessage {
    local: boolean;
    error: boolean;
    sendError?: string;
}

export type TrackedChatMessageItem = LocalChatMessage | HttpModels.ChatMessage;

export type HistoryFilterStatus = typeof MissionStatus.Success | typeof MissionStatus.Failed | typeof MissionStatus.ServerError | typeof MissionStatus.Aborted | typeof MissionStatus.Refused | typeof MissionStatus.NoContact | typeof MissionStatus.Canceled;
