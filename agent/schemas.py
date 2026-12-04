from pydantic import BaseModel, Field


class MaterialSummary(BaseModel):
    """A structured summary of ONE study material, written only from its text."""

    title: str = Field(description="A short title for the material.")
    main_topic: str = Field(description="What the material is about, in 1-2 sentences.")
    key_points: list[str] = Field(
        description="The most important ideas, 3-7 bullet points, one sentence each."
    )
    key_terms: list[str] = Field(
        description='Important terms with a short meaning, written as "term: meaning". Empty list if none.'
    )
    formulas: list[str] = Field(
        description='Formulas from the material in plain text, written as "formula: meaning". Empty list if none.'
    )
    one_line_takeaway: str = Field(description="One sentence a student should remember before the exam.")


class QuizQuestion(BaseModel):
    """One multiple-choice question about the study material."""

    question: str = Field(description="The question, answerable from the material alone.")
    options: list[str] = Field(description="Exactly 4 answer options, without letters like 'A)'.")
    answer: str = Field(description="The correct option, copied exactly from options.")
    explanation: str = Field(
        description="One or two sentences on why the answer is correct, based on the material."
    )


class Quiz(BaseModel):
    """A multiple-choice quiz made only from one study material."""

    topic: str = Field(description="The topic of the quiz in a few words.")
    questions: list[QuizQuestion]
