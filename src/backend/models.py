from datetime import datetime, timezone

from flask_sqlalchemy import SQLAlchemy


db = SQLAlchemy()


class Users(db.Model):
    __table_args__ = (
        db.Index("uq_users_username", "username", unique=True),
        db.Index("uq_users_email", "email", unique=True),
    )
    id = db.Column('id', db.Integer, primary_key=True)
    username = db.Column(db.String(200))
    email = db.Column(db.String(100))
    password = db.Column(db.Text, nullable=False)
    conversations = db.relationship("Conversations", backref="user", lazy=True, cascade="all, delete-orphan")


class Problems(db.Model):
    # Never reuse the ID of a deleted problem: links and local copies may still refer to it.
    __table_args__ = {"sqlite_autoincrement": True}
    id = db.Column(db.Integer, primary_key=True)
    slug = db.Column(db.String(100), unique=True)  # only catalog problems have one
    owner_id = db.Column(db.Integer, db.ForeignKey("users.id"), index=True)  # empty: catalog problem
    title = db.Column(db.String(200), nullable=False)
    difficulty = db.Column(db.String(10))
    topics = db.Column(db.JSON, nullable=False)
    summary = db.Column(db.Text, nullable=False)
    link = db.Column(db.String(500))
    credit = db.Column(db.Text)
    signature = db.Column(db.JSON, nullable=False)
    tests = db.Column(db.JSON, nullable=False)
    solutions = db.relationship("Solutions", cascade="all, delete-orphan")
    notes = db.relationship("Notes", cascade="all, delete-orphan")
    conversations = db.relationship("Conversations", cascade="all, delete-orphan")


class Solutions(db.Model):
    __table_args__ = (db.UniqueConstraint("user_id", "problem_id", "language", name="uq_solutions"),)
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    problem_id = db.Column(db.Integer, db.ForeignKey("problems.id"), nullable=False, index=True)
    language = db.Column(db.String(20), nullable=False)
    code = db.Column(db.Text, nullable=False)
    solved = db.Column(db.Boolean, nullable=False, default=False)
    updated_at = db.Column(db.DateTime, nullable=False)


class Notes(db.Model):
    __table_args__ = (db.UniqueConstraint("user_id", "problem_id", name="uq_notes"),)
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    problem_id = db.Column(db.Integer, db.ForeignKey("problems.id"), nullable=False, index=True)
    content = db.Column(db.Text, nullable=False)
    updated_at = db.Column(db.DateTime, nullable=False)


class Conversations(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    problem_id = db.Column(db.Integer, db.ForeignKey("problems.id"))
    created_at = db.Column(db.DateTime, default=lambda:datetime.now(timezone.utc))
    messages = db.relationship("Messages", backref="conversation", lazy=True, cascade="all, delete-orphan")


class Messages(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    conversation_id = db.Column(db.Integer, db.ForeignKey("conversations.id"), nullable=False)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"))
    role = db.Column(db.String, nullable=False)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=lambda:datetime.now(timezone.utc))


def build_prompt(conversation_id, user_id):
    msgs = Messages.query.filter_by(conversation_id=conversation_id, user_id=user_id).order_by(Messages.created_at).all()
    history = [
        {"role": "system", "content": (f"{conversation_id}")},
        {"role": "system", "content": "You are an algorithm tutor. Do not provide full code. Only give explanations, hints, and pseudocode."}
    ]
    for m in msgs:
        history.append({"role": m.role, "content": m.content})
    return history
