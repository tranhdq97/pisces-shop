"""PATCH helpers."""

from pydantic import BaseModel


def changed_fields(payload: BaseModel, *, nullable: frozenset[str] | set[str] = frozenset()) -> dict:
    """Fields the client actually sent. An explicit null clears a field only when it is nullable."""
    sent = payload.model_dump(exclude_unset=True)
    return {name: value for name, value in sent.items() if value is not None or name in nullable}
