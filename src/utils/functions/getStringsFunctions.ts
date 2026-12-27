import { CancellationReason, CodeType, MissionStatus, Rating, Scopes, ThreatLevel } from "@medrunner/api-sdk";

import { i18n } from "@/i18n.ts";

export function getLanguageString(languageLocal: string): string {
    const { t } = i18n.global;
    switch (languageLocal) {
        case "en-US":
            return "English (US)";
        case "fr-FR":
            return "Français";
        case "de-DE":
            return "Deutsch";
        case "es-MX":
            return "Español (México)";
        case "da-DK":
            return "Dansk";
        case "zh-TW":
            return "繁体中文";
        case "nl-NL":
            return "Nederlands";
        case "pt-BR":
            return "Português (Brasil)";
        case "ru-RU":
            return "Русский";
        case "zh-CN":
            return "简体中文";
        case "no-NO":
            return "Norsk";
        case "en-GB":
            return "English (GB)";
        case "cs-CZ":
            return "Česko";
        default:
            return t("history_unknown");
    }
}

export function getThreatString(level: number | null | undefined): string {
    const { t } = i18n.global;
    switch (level) {
        case ThreatLevel.Low:
            return t("history_low");
        case ThreatLevel.Medium:
            return t("history_medium");
        case ThreatLevel.High:
            return t("history_high");

        default:
            return t("history_unknown");
    }
}

export function getRatingString(rating: number | null | undefined): string {
    const { t } = i18n.global;
    switch (rating) {
        case Rating.Good:
            return t("history_good");
        case Rating.Bad:
            return t("history_bad");

        default:
            return t("history_noRating");
    }
}

export function getCancelReasonString(reason: number | null | undefined): string {
    const { t } = i18n.global;
    switch (reason) {
        case CancellationReason.Rescued:
            return t("history_rescued");
        case CancellationReason.SuccumbedToWounds:
            return t("history_bledOut");
        case CancellationReason.ServerError:
            return t("history_serverIssue");
        case CancellationReason.Respawned:
            return t("history_respawned");
        case CancellationReason.Other:
            return t("history_other");

        default:
            return t("history_unknown");
    }
}

export function getStatusString(id: number | null | undefined): string {
    const { t } = i18n.global;
    switch (id) {
        case MissionStatus.Created:
            return t("history_created");
        case MissionStatus.Received:
            return t("history_received");
        case MissionStatus.Triage:
            return t("history_triage");
        case MissionStatus.InProgress:
            return t("history_inProgress");
        case MissionStatus.Success:
            return t("history_completed");
        case MissionStatus.Failed:
            return t("history_failed");
        case MissionStatus.NoContact:
            return t("history_noContact");
        case MissionStatus.Canceled:
            return t("history_canceled");
        case MissionStatus.Refused:
            return t("history_refused");
        case MissionStatus.Aborted:
            return t("history_aborted");
        case MissionStatus.ServerError:
            return t("history_serverError");
        default:
            return t("tracking_unknown");
    }
}

export function getCodeTypeString(type: number | null | undefined): string {
    const { t } = i18n.global;
    switch (type) {
        case CodeType.CitizenCon2954:
            return "CitizenCon 2954";

        default:
            return t("history_unknown");
    }
}

export function getEmergencyStatusTitle(status: number | null | undefined): string {
    const { t } = i18n.global;
    switch (status) {
        case MissionStatus.Received:
            return t("tracking_messageReceived");
        case MissionStatus.Triage:
            return t("tracking_triageTitle");
        case MissionStatus.InProgress:
            return t("tracking_helpOnTheWay");
        case MissionStatus.Success:
            return t("tracking_operationSuccessful");
        case MissionStatus.Failed:
            return t("tracking_operationFailed");
        case MissionStatus.NoContact:
            return t("tracking_operationNoContact");
        case MissionStatus.Canceled:
            return t("tracking_operationCanceled");
        case MissionStatus.Refused:
            return t("tracking_operationRefused");
        case MissionStatus.Aborted:
            return t("tracking_operationAborted");
        case MissionStatus.ServerError:
            return t("tracking_serverError");
        default:
            return "Unknown";
    }
}

export function getEmergencyStatusSubtitle(status: number | null | undefined): string {
    const { t } = i18n.global;
    switch (status) {
        case MissionStatus.Received:
            return t("tracking_statusTextReceived");
        case MissionStatus.Triage:
            return t("tracking_triageSubtitle");
        case MissionStatus.InProgress:
            return t("tracking_statusTextOnTheirWay");
        case MissionStatus.Success:
            return t("tracking_statusTextSuccess");
        case MissionStatus.Failed:
            return t("tracking_statusTextFailed");
        case MissionStatus.NoContact:
            return t("tracking_statusTextNoContact");
        case MissionStatus.Canceled:
            return t("tracking_statusTextConfirmedCanceled");
        case MissionStatus.Refused:
            return t("tracking_statusTextRefused");
        case MissionStatus.Aborted:
            return t("tracking_statusTextAborted");
        case MissionStatus.ServerError:
            return t("tracking_statusTextServerError");
        default:
            return "Unknown";
    }
}

export function getTokenScopeString(scope: string): string {
    const { t } = i18n.global;
    switch (scope) {
        case Scopes.ClientRead:
            return "Client Read";
        case Scopes.ClientWrite:
            return "Client Write";
        case Scopes.ProfileClientRead:
            return "Client Profile Read";
        case Scopes.ProfileClientWrite:
            return "Client Profile Write";
        case Scopes.OrgSettingsClientRead:
            return "Public Organization Settings Read";
        case Scopes.StaffRead:
            return "Staff Read";
        case Scopes.StaffWrite:
            return "Staff Write";
        case Scopes.ProfileStaffRead:
            return "Staff Profile Read";
        case Scopes.ProfileStaffWrite:
            return "Staff Profile Write";
        case Scopes.OrgSettingsStaffRead:
            return "Staff Organization Settings And Statistics Read";

        default:
            return t("history_unknown");
    }
}

export function getStatusColor(id: number | null | undefined): string {
    switch (id) {
        case MissionStatus.Success:
            return "bg-emerald-100 text-emerald-800";
        case MissionStatus.Failed:
            return "bg-red-100 text-red-800";
        case MissionStatus.NoContact:
            return "bg-blue-100 text-blue-800";
        case MissionStatus.Canceled:
            return "bg-orange-100 text-orange-800";
        case MissionStatus.Refused:
            return "bg-violet-100 text-violet-800";
        case MissionStatus.Aborted:
            return "bg-teal-100 text-teal-800";
        case MissionStatus.ServerError:
            return "bg-pink-100 text-pink-800";
        case MissionStatus.Created:
        case MissionStatus.Received:
        case MissionStatus.Triage:
        case MissionStatus.InProgress:
            return "bg-slate-100 text-slate-800";
        default:
            return "bg-gray-100 text-gray-800";
    }
}
