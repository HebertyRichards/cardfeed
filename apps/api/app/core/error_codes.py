from enum import StrEnum
from typing import NamedTuple


class ErrorType(StrEnum):
    VALIDATION = "validation"
    AUTHENTICATION = "authentication"
    PERMISSION = "permission"
    NOT_FOUND = "not_found"
    CONFLICT = "conflict"
    RATE_LIMIT = "rate_limit"
    UNAVAILABLE = "unavailable"
    UPSTREAM = "upstream"
    INTERNAL = "internal"


class ErrorCode(StrEnum):
    BAD_REQUEST = "BAD_REQUEST"
    VALIDATION_ERROR = "VALIDATION_ERROR"
    UNAUTHORIZED = "UNAUTHORIZED"
    FORBIDDEN = "FORBIDDEN"
    NOT_FOUND = "NOT_FOUND"
    METHOD_NOT_ALLOWED = "METHOD_NOT_ALLOWED"
    CONFLICT = "CONFLICT"
    TOO_MANY_REQUESTS = "TOO_MANY_REQUESTS"
    TEMPORARILY_UNAVAILABLE = "TEMPORARILY_UNAVAILABLE"
    INTERNAL_ERROR = "INTERNAL_ERROR"
    INVALID_CREDENTIALS = "INVALID_CREDENTIALS"
    EMAIL_IN_USE = "EMAIL_IN_USE"
    EMAIL_NOT_VERIFIED = "EMAIL_NOT_VERIFIED"
    INVALID_TIME_ZONE = "INVALID_TIME_ZONE"
    TIME_ZONE_CHANGE_LOCKED = "TIME_ZONE_CHANGE_LOCKED"
    INVALID_TOKEN = "INVALID_TOKEN"  # noqa: S105 (error code, not a secret)
    INVALID_STATE = "INVALID_STATE"
    ACCOUNT_EXISTS = "ACCOUNT_EXISTS"
    GOOGLE_LOGIN_DISABLED = "GOOGLE_LOGIN_DISABLED"
    GOOGLE_LOGIN_FAILED = "GOOGLE_LOGIN_FAILED"
    CARD_NOT_DUE = "CARD_NOT_DUE"
    EXAM_LOCKED = "EXAM_LOCKED"
    EXAM_COOLDOWN = "EXAM_COOLDOWN"
    EXAM_EXPIRED = "EXAM_EXPIRED"
    EXAM_ALREADY_SUBMITTED = "EXAM_ALREADY_SUBMITTED"
    CARD_INCOMPLETE = "CARD_INCOMPLETE"
    LEVEL_BANDS_MISSING = "LEVEL_BANDS_MISSING"
    WRONG_PASSWORD = "WRONG_PASSWORD"  # noqa: S105 (error code, not a secret)
    PASSWORD_NOT_SET = "PASSWORD_NOT_SET"  # noqa: S105 (error code, not a secret)
    PROMPT_REJECTED = "PROMPT_REJECTED"
    AI_LIMIT_REACHED = "AI_LIMIT_REACHED"
    AI_UNAVAILABLE = "AI_UNAVAILABLE"
    WORD_EXISTS = "WORD_EXISTS"
    STORAGE_UNAVAILABLE = "STORAGE_UNAVAILABLE"
    ACCOUNT_PAUSED = "ACCOUNT_PAUSED"
    PAUSE_NOT_ALLOWED = "PAUSE_NOT_ALLOWED"
    ALREADY_PAUSED = "ALREADY_PAUSED"
    NOT_PAUSED = "NOT_PAUSED"
    PAUSE_MIN_DURATION_NOT_REACHED = "PAUSE_MIN_DURATION_NOT_REACHED"
    EXAM_ATTEMPT_OPEN = "EXAM_ATTEMPT_OPEN"
    PLAN_CHANGE_NOT_ALLOWED = "PLAN_CHANGE_NOT_ALLOWED"
    AUDIO_QUOTA_REACHED = "AUDIO_QUOTA_REACHED"
    AUDIO_DISABLED = "AUDIO_DISABLED"
    DECK_LIMIT_REACHED = "DECK_LIMIT_REACHED"
    DECK_FULL = "DECK_FULL"
    DECK_LOCKED = "DECK_LOCKED"
    CARD_EXISTS = "CARD_EXISTS"
    CARD_CHECK_FAILED = "CARD_CHECK_FAILED"
    DECK_EMPTY = "DECK_EMPTY"
    APPEAL_NOT_ALLOWED = "APPEAL_NOT_ALLOWED"


class ErrorSpec(NamedTuple):
    status: int
    type: ErrorType
    message: str


E = ErrorCode
T = ErrorType

ERRORS: dict[ErrorCode, ErrorSpec] = {
    E.BAD_REQUEST: ErrorSpec(400, T.VALIDATION, "Bad request"),
    E.VALIDATION_ERROR: ErrorSpec(422, T.VALIDATION, "Invalid fields"),
    E.UNAUTHORIZED: ErrorSpec(401, T.AUTHENTICATION, "Sign in to continue"),
    E.FORBIDDEN: ErrorSpec(403, T.PERMISSION, "Forbidden"),
    E.NOT_FOUND: ErrorSpec(404, T.NOT_FOUND, "Not found"),
    E.METHOD_NOT_ALLOWED: ErrorSpec(405, T.VALIDATION, "Method not allowed"),
    E.CONFLICT: ErrorSpec(409, T.CONFLICT, "Conflict"),
    E.TOO_MANY_REQUESTS: ErrorSpec(429, T.RATE_LIMIT, "Too many attempts, try again later"),
    E.TEMPORARILY_UNAVAILABLE: ErrorSpec(503, T.UNAVAILABLE, "Try again in a few minutes"),
    E.INTERNAL_ERROR: ErrorSpec(500, T.INTERNAL, "Something went wrong"),
    E.INVALID_CREDENTIALS: ErrorSpec(401, T.AUTHENTICATION, "Incorrect email or password"),
    E.EMAIL_IN_USE: ErrorSpec(409, T.CONFLICT, "This email already has an account"),
    E.EMAIL_NOT_VERIFIED: ErrorSpec(403, T.PERMISSION, "Verify your email to use this feature"),
    E.INVALID_TIME_ZONE: ErrorSpec(422, T.VALIDATION, "Unknown time zone"),
    E.TIME_ZONE_CHANGE_LOCKED: ErrorSpec(409, T.CONFLICT, "The time zone can change once every 30 days"),
    E.INVALID_TOKEN: ErrorSpec(400, T.VALIDATION, "This link is invalid or has expired"),
    E.INVALID_STATE: ErrorSpec(400, T.VALIDATION, "Sign-in expired, start again"),
    E.ACCOUNT_EXISTS: ErrorSpec(409, T.CONFLICT, "Sign in with your password instead"),
    E.GOOGLE_LOGIN_DISABLED: ErrorSpec(503, T.UNAVAILABLE, "Google sign-in is not available"),
    E.GOOGLE_LOGIN_FAILED: ErrorSpec(502, T.UPSTREAM, "Google sign-in failed, try again"),
    E.CARD_NOT_DUE: ErrorSpec(409, T.CONFLICT, "This card is not due for review yet"),
    E.EXAM_LOCKED: ErrorSpec(409, T.CONFLICT, "Review every card of the level before the exam"),
    E.EXAM_COOLDOWN: ErrorSpec(409, T.CONFLICT, "A new attempt opens 12 hours after the last one"),
    E.EXAM_EXPIRED: ErrorSpec(409, T.CONFLICT, "This attempt has expired"),
    E.EXAM_ALREADY_SUBMITTED: ErrorSpec(409, T.CONFLICT, "This attempt was already submitted"),
    E.CARD_INCOMPLETE: ErrorSpec(409, T.CONFLICT, "Add the example and the translation before publishing"),
    E.LEVEL_BANDS_MISSING: ErrorSpec(409, T.CONFLICT, "Set the level bands of this language first"),
    E.WRONG_PASSWORD: ErrorSpec(403, T.PERMISSION, "The current password is incorrect"),
    E.PASSWORD_NOT_SET: ErrorSpec(409, T.CONFLICT, "Set a password with 'forgot password' first"),
    E.PROMPT_REJECTED: ErrorSpec(422, T.VALIDATION, "Rewrite the message and try again"),
    E.AI_LIMIT_REACHED: ErrorSpec(429, T.RATE_LIMIT, "Today's limit is used up; it resets at midnight"),
    E.AI_UNAVAILABLE: ErrorSpec(503, T.UNAVAILABLE, "The tutor is unavailable, try again in a few minutes"),
    E.WORD_EXISTS: ErrorSpec(409, T.CONFLICT, "This word is already in your words"),
    E.STORAGE_UNAVAILABLE: ErrorSpec(503, T.UNAVAILABLE, "Audio is unavailable, try again later"),
    E.ACCOUNT_PAUSED: ErrorSpec(403, T.PERMISSION, "This account is paused; resume it to study"),
    E.PAUSE_NOT_ALLOWED: ErrorSpec(403, T.PERMISSION, "This account can't be paused now"),
    E.ALREADY_PAUSED: ErrorSpec(409, T.CONFLICT, "This account is already paused"),
    E.NOT_PAUSED: ErrorSpec(409, T.CONFLICT, "This account is not paused"),
    E.PAUSE_MIN_DURATION_NOT_REACHED: ErrorSpec(409, T.CONFLICT, "A pause can only end after 15 days"),
    E.EXAM_ATTEMPT_OPEN: ErrorSpec(409, T.CONFLICT, "Finish the open exam before pausing"),
    E.PLAN_CHANGE_NOT_ALLOWED: ErrorSpec(409, T.CONFLICT, "This plan change isn't allowed now"),
    E.AUDIO_QUOTA_REACHED: ErrorSpec(429, T.RATE_LIMIT, "Your audio quota is used up for now"),
    E.AUDIO_DISABLED: ErrorSpec(503, T.UNAVAILABLE, "Voice is off in this app"),
    E.DECK_LIMIT_REACHED: ErrorSpec(409, T.CONFLICT, "Your plan has no room for another deck"),
    E.DECK_FULL: ErrorSpec(409, T.CONFLICT, "This deck is full"),
    E.DECK_LOCKED: ErrorSpec(409, T.CONFLICT, "Saved words are managed from the words page"),
    E.CARD_EXISTS: ErrorSpec(409, T.CONFLICT, "This word is already in this deck"),
    E.CARD_CHECK_FAILED: ErrorSpec(422, T.VALIDATION, "Use the word in the example, and no links or markup"),
    E.DECK_EMPTY: ErrorSpec(409, T.CONFLICT, "Add a card before publishing"),
    E.APPEAL_NOT_ALLOWED: ErrorSpec(409, T.CONFLICT, "Only a blocked text can be appealed, once"),
}

GENERIC_BY_STATUS = {
    ERRORS[code].status: code
    for code in (
        E.BAD_REQUEST,
        E.UNAUTHORIZED,
        E.FORBIDDEN,
        E.NOT_FOUND,
        E.METHOD_NOT_ALLOWED,
        E.CONFLICT,
        E.TOO_MANY_REQUESTS,
    )
}
