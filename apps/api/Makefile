# Run from apps/api with the virtualenv active.
.PHONY: install lock check lint format test audit migrate run

install:
	python -m pip install --require-hashes -r requirements-dev.txt

lock:
	pip-compile --generate-hashes --strip-extras -o requirements.txt requirements.in
	pip-compile --generate-hashes --strip-extras --allow-unsafe -o requirements-dev.txt requirements-dev.in

lint:
	ruff check .
	ruff format --check .
	mypy app

format:
	ruff check --fix .
	ruff format .

test:
	pytest -q

audit:
	pip-audit -r requirements.txt --require-hashes --disable-pip

check: lint test audit

migrate:
	alembic upgrade head


run:
	uvicorn app.main:create_app --factory --reload --no-server-header
