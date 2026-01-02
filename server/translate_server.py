#!/usr/bin/env python3
"""
Simple HTTP server wrapper for plamo-translate CLI.
For local use with Chrome extension.
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
import subprocess
import logging

app = Flask(__name__)
CORS(app)  # Allow requests from Chrome extension

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@app.route('/translate', methods=['POST'])
def translate():
    """Translate text using plamo-translate CLI."""
    try:
        data = request.json
        text = data.get('text', '')
        from_lang = data.get('from', 'English')
        to_lang = data.get('to', 'Japanese')

        if not text:
            return jsonify({'error': 'No text provided'}), 400

        logger.info(f"Translating from {from_lang} to {to_lang}: {text[:50]}...")

        # Call plamo-translate CLI
        # Note: First run will be slow as it loads the model, but subsequent runs are cached
        result = subprocess.run(
            [
                'plamo-translate',
                '--input', text,
                '--from', from_lang,
                '--to', to_lang,
                '--no-stream'
            ],
            capture_output=True,
            text=True,
            timeout=120
        )

        if result.returncode != 0:
            logger.error(f"Translation failed: {result.stderr}")
            return jsonify({'error': 'Translation failed', 'details': result.stderr}), 500

        translated_text = result.stdout.strip()
        logger.info(f"Translation result: {translated_text[:50]}...")

        return jsonify({
            'translated': translated_text,
            'from': from_lang,
            'to': to_lang
        })

    except subprocess.TimeoutExpired:
        return jsonify({'error': 'Translation timeout'}), 504
    except Exception as e:
        logger.exception("Error during translation")
        return jsonify({'error': str(e)}), 500


@app.route('/health', methods=['GET'])
def health():
    """Health check endpoint."""
    return jsonify({'status': 'ok'})


def main():
    """Main entry point."""
    print("Starting translation server on http://localhost:8080")
    print("Press Ctrl+C to stop")
    app.run(host='localhost', port=8080, debug=True)


if __name__ == '__main__':
    main()
