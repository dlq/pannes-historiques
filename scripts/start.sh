set -eu

exec gunicorn --config python:app.gunicorn_config --bind 0.0.0.0:8080 --workers 1 --threads 8 --timeout 120 'app.web:create_app()'
