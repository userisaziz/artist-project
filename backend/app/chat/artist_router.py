import uuid

from fastapi import APIRouter, Depends, Query

from app.chat.dependencies import (
    artist_participant,
    get_chat_service,
    limit_messages,
    limit_opens,
    valid_artist_conversation,
)
from app.chat.models import Conversation
from app.chat.schemas import ConversationOut, ConversationPage, MessageIn, MessageOut, MessagePage, OpenFromBookingIn
from app.chat.service import ChatService, Participant
from app.core.auth import current_artist, get_current_user
from app.quote.dependencies import get_quote_service
from app.quote.service import QuoteService
from app.shared.responses import errors
from app.user.models import User

# An approved artist's chats with customers. Draft, pending or rejected profiles get 409.
router = APIRouter(
    prefix="/artists/me/conversations", tags=["artist chat"], responses=errors(401, 403, 404, 409, 422, 429)
)
# The same enquiries as app.quote.artist_router; this one opens the chat about one of them.
enquiry_router = APIRouter(
    prefix="/artists/me/enquiries", tags=["artist chat"], responses=errors(401, 403, 404, 409, 422, 429)
)


@router.post(
    "",
    response_model=ConversationOut,
    status_code=200,
    summary="Open (or reopen) a chat with a booking's customer",
    dependencies=[Depends(limit_opens)],
)
async def open_conversation(
    body: OpenFromBookingIn,
    participant: Participant = Depends(artist_participant),
    chats: ChatService = Depends(get_chat_service),
) -> dict:
    return await chats.open_from_booking(participant, body.booking_id)


@enquiry_router.post(
    "/{enquiry_id}/conversation",
    response_model=ConversationOut,
    status_code=200,
    summary="Open (or reopen) a chat about one of my enquiries",
    description="Returns the chat with the enquiry's customer, creating it if needed; the chat's enquiry_id is this "
    "enquiry. Another artist's enquiry is 404.",
    dependencies=[Depends(limit_opens)],
)
async def open_enquiry_conversation(
    enquiry_id: uuid.UUID,
    user: User = Depends(current_artist),
    participant: Participant = Depends(artist_participant),
    quotes: QuoteService = Depends(get_quote_service),
    chats: ChatService = Depends(get_chat_service),
) -> dict:
    enquiry = await quotes.artist_enquiry(user, enquiry_id)
    return await chats.open_for_enquiry(participant, enquiry.customer_id, enquiry.id)


@router.get("", response_model=ConversationPage, status_code=200, summary="My client chats, latest message first")
async def list_conversations(
    q: str | None = Query(None, max_length=100, description="Client name contains"),
    limit: int = Query(20, ge=1, le=100),
    cursor: str | None = None,
    participant: Participant = Depends(artist_participant),
    chats: ChatService = Depends(get_chat_service),
) -> dict:
    items, next_cursor = await chats.inbox(participant, q, limit, cursor)
    return {"items": items, "next_cursor": next_cursor}


@router.get("/{conversation_id}", response_model=ConversationOut, status_code=200, summary="One conversation")
async def get_conversation(
    conversation: Conversation = Depends(valid_artist_conversation),
    participant: Participant = Depends(artist_participant),
    chats: ChatService = Depends(get_chat_service),
) -> dict:
    return await chats.get(participant, conversation)


@router.get(
    "/{conversation_id}/messages", response_model=MessagePage, status_code=200, summary="Messages, newest first"
)
async def list_messages(
    limit: int = Query(30, ge=1, le=100),
    cursor: str | None = None,
    conversation: Conversation = Depends(valid_artist_conversation),
    participant: Participant = Depends(artist_participant),
    chats: ChatService = Depends(get_chat_service),
) -> dict:
    items, next_cursor = await chats.messages(participant, conversation, limit, cursor)
    return {"items": items, "next_cursor": next_cursor}


@router.post(
    "/{conversation_id}/messages",
    response_model=MessageOut,
    status_code=201,
    summary="Send a message",
    dependencies=[Depends(limit_messages)],
)
async def send_message(
    body: MessageIn,
    conversation: Conversation = Depends(valid_artist_conversation),
    participant: Participant = Depends(artist_participant),
    chats: ChatService = Depends(get_chat_service),
    user: User = Depends(get_current_user),
) -> dict:
    return await chats.send(participant, conversation, body.text, body.photo_key, user.id)


@router.post("/{conversation_id}/read", response_model=ConversationOut, status_code=200, summary="Mark as read")
async def mark_read(
    conversation: Conversation = Depends(valid_artist_conversation),
    participant: Participant = Depends(artist_participant),
    chats: ChatService = Depends(get_chat_service),
) -> dict:
    return await chats.mark_read(participant, conversation)
