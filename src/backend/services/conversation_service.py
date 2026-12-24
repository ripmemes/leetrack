from typing import Any

from models import Conversations, Messages, db


class ConversationService:
    """Handles CRUD operations for conversations and messages."""

    def get_or_create_conversation(
        self, user_id: int, problem_id: int | None = None, conversation_id: int | None = None
    ) -> Conversations:
        """Retrieves an existing conversation or creates a new one."""
        convo = None
        if conversation_id:
            convo = Conversations.query.filter_by(id=conversation_id, user_id=user_id).first()

        if not convo:
            convo = Conversations(user_id=user_id, problem_id=problem_id)
            db.session.add(convo)
            db.session.flush()

        return convo

    def find_conversation(
        self, conversation_id: int, user_id: int, problem_id: int | None
    ) -> Conversations | None:
        """Returns the user's conversation about this problem, or None."""
        return Conversations.query.filter_by(
            id=conversation_id, user_id=user_id, problem_id=problem_id
        ).first()

    def add_message(
        self, conversation_id: int, user_id: int, role: str, content: str
    ) -> Messages:
        """Adds a message to an active conversation and persists it."""
        msg = Messages(
            conversation_id=conversation_id,
            user_id=user_id,
            role=role,
            content=content,
        )
        db.session.add(msg)
        return msg

    def get_user_conversations(self, user_id: int, problem_id: int | None = None) -> list[dict[str, Any]]:
        """Returns a user's conversations, oldest first, optionally only those about one problem."""
        convos = Conversations.query.filter_by(user_id=user_id).order_by(Conversations.id).all()
        return [
            {
                "id": c.id,
                "created_at": c.created_at.isoformat() if c.created_at else None,
                "user_id": c.user_id,
                "problem_id": c.problem_id,
            }
            for c in convos
            if problem_id is None or c.problem_id == problem_id
        ]

    def get_conversation_messages(self, conversation_id: int, user_id: int) -> list[dict[str, Any]]:
        """Returns ordered messages for a conversation."""
        messages = (
            Messages.query.filter_by(conversation_id=conversation_id, user_id=user_id)
            .order_by(Messages.created_at, Messages.id)
            .all()
        )
        return [
            {"role": m.role, "content": m.content, "created_at": m.created_at.isoformat() if m.created_at else None}
            for m in messages
        ]

    def delete_conversation(self, conversation_id: int, user_id: int) -> bool:
        """Deletes a conversation if it belongs to the user."""
        convo = Conversations.query.filter_by(id=conversation_id, user_id=user_id).first()
        if not convo:
            return False

        db.session.delete(convo)
        db.session.commit()
        return True
