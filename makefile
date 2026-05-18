# Claude Review GitHub Action Makefile
# Auto-generates documentation and provides common development tasks

.PHONY: all docs gen-docs gen-toc help

.DEFAULT_GOAL := help

help: ## Show this help
	@fgrep -h "##" $(MAKEFILE_LIST) | fgrep -v fgrep | sed -e 's/\\$$//' | sed -e 's/##//'

docs: gen-docs gen-toc ## Regenerate README from action.yml and update its TOC

gen-docs: ## Generate README sections from action.yml using action-docs
	@echo "Generating documentation from action.yml..."
	@npx action-docs --no-banner --update-readme

gen-toc: ## Regenerate README table of contents
	@echo "Regenerating README table of contents..."
	@npx markdown-toc -i README.md --bullets='*'
