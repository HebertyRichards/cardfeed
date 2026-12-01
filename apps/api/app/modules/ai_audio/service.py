from typing import Annotated

from fastapi import Depends, Request

from app.modules.ai_audio.chat import ChatMessage, ChatModel
from app.modules.ai_audio.guard import clean_text, clean_word

__all__ = ["ChatDep", "ChatMessage", "ChatModel", "clean_text", "clean_word", "get_chat"]


def get_chat(request: Request) -> ChatModel:
    chat: ChatModel = request.app.state.chat
    return chat


ChatDep = Annotated[ChatModel, Depends(get_chat)]
