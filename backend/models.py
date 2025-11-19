from sqlalchemy import Column, Integer, String, Float, ForeignKey
from sqlalchemy.orm import relationship
from database import Base

class Session(Base):
    __tablename__ = "sessions"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    theme = Column(String)
    time_limit = Column(Integer, nullable=True)  # 秒単位、任意

    words = relationship("Word", back_populates="session")


class Word(Base):
    __tablename__ = "words"

    id = Column(Integer, primary_key=True, index=True)
    text = Column(String, index=True)
    timestamp = Column(Float)
    session_id = Column(Integer, ForeignKey("sessions.id"))

    session = relationship("Session", back_populates="words")
