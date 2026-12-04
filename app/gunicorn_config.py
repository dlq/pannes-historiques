"""Use the same safe formatter for Gunicorn process and request errors."""

from .logging import logging_config

logconfig_dict = logging_config()
