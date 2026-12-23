"""Database commands. Run from the repository root:

python src/backend/manage.py db upgrade       create or update the tables
python src/backend/manage.py import-catalog   add or update the catalog problems
python src/backend/manage.py db migrate -m "<change>"   write a migration after changing models.py
"""
from pathlib import Path

from flask.cli import FlaskGroup

from app import app, problem_service

cli = FlaskGroup(create_app=lambda: app)


@cli.command("import-catalog")
def import_catalog() -> None:
    """Add or update the catalog problems."""
    with app.app_context():
        count = problem_service.import_catalog(Path(__file__).resolve().parent / "catalog")
    print(f"Imported {count} problems.")


if __name__ == "__main__":
    cli()
