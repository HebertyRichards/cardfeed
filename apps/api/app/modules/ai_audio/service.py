from typing import Annotated

from fastapi import Depends, Request

from app.modules.ai_audio.chat import ChatMessage, ChatModel

__all__ = ["ChatDep", "ChatMessage", "ChatModel", "get_chat"]


def get_chat(request: Request) -> ChatModel:
    chat: ChatModel = request.app.state.chat
    return chat


ChatDep = Annotated[ChatModel, Depends(get_chat)]
