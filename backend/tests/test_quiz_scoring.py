from types import SimpleNamespace

from app.services.study_service import score_answers


def test_quiz_scoring_handles_correct_incorrect_and_unanswered():
    questions = [
        SimpleNamespace(id="one", correct_answer="B", explanation="The text says B."),
        SimpleNamespace(id="two", correct_answer="True", explanation="Supported by the text."),
        SimpleNamespace(id="three", correct_answer="C", explanation="The text says C."),
    ]

    correct, results = score_answers(questions, {"one": "b", "two": "False"})

    assert correct == 1
    assert [result["correct"] for result in results] == [True, False, False]
    assert results[2]["correct_answer"] == "C"
