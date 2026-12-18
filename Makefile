.PHONY: help check validate test build audit serve

PORT ?= 8000

help:
	@echo "Hobby Atlas commands:"
	@echo "  make check     Validate catalogs, rebuild standalone bundle, and run tests"
	@echo "  make validate  Validate data/hobbies.json and data/interests.json"
	@echo "  make build     Rebuild hobby-atlas-standalone.html"
	@echo "  make test      Run Node test suite"
	@echo "  make audit     Report Directory -> Explore coverage and overlap candidates"
	@echo "  make serve     Start local static server on http://localhost:$(PORT)"

check: validate build test

validate:
	python3 scripts/validate_catalog.py

build:
	python3 scripts/build_standalone.py

test:
	node --test tests/run_tests.mjs

audit:
	python3 scripts/audit_directory.py

serve:
	python3 -m http.server $(PORT)
