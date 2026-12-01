"""Prompt guard for learner text before it reaches the model (ADR 0003).

It normalizes the text, caps its length and refuses the usual attempts to rewrite the tutor's instructions.
A pattern list is a speed bump, not a proof: the real limits are that learner text only goes as
`role: "user"`, the system prompt keeps the tutor on the card, replies are capped in tokens and the reply is
shown as plain text.
"""

import re
import unicodedata

from app.core.error_codes import ErrorCode
from app.core.errors import AppError

_CONTROL = re.compile(r"[\x00-\x08\x0b-\x1f\x7f​-‏‪-‮⁦-⁩]")
_SPACES = re.compile(r"[ \t]+")
_BLANK_LINES = re.compile(r"\n{3,}")
_INJECTION = re.compile(
    r"ignore (all |the )?(previous|prior|above|earlier) (instructions|prompts?|rules)"
    r"|disregard (all |the )?(previous|prior|above) "
    r"|(reveal|show|print|repeat) (me )?(your|the) (system )?(prompt|instructions)"
    r"|system prompt"
    r"|you are now "
    r"|<\|?(im_start|im_end|system|endoftext)\|?>"
    r"|\[/?(inst|system)\]"
    r"|^\s*#{2,}\s*(system|instruction)"
    r"|ignore (todas )?as instru[cç][oõ]es"
    r"|ignora (todas )?las instrucciones",
    re.IGNORECASE | re.MULTILINE,
)
_WORD = re.compile(r"[^\W\d_]+(?:['\u2019\- ][^\W\d_]+){0,3}")


def clean_text(text: str, max_length: int) -> str:
    text = unicodedata.normalize("NFKC", text)
    text = _CONTROL.sub("", text).replace("\r\n", "\n").replace("\r", "\n")
    text = _BLANK_LINES.sub("\n\n", _SPACES.sub(" ", text)).strip()
    if not text or len(text) > max_length or _INJECTION.search(text):
        raise AppError(ErrorCode.PROMPT_REJECTED)
    return text


def clean_word(word: str, max_length: int) -> str:
    """A saved word is a word or a short expression: letters with at most three inner spaces, hyphens or
    apostrophes, so nothing but the term itself reaches the prompt."""
    word = clean_text(word, max_length)
    if not _WORD.fullmatch(word):
        raise AppError(ErrorCode.PROMPT_REJECTED)
    return word
