import * as vscode from "vscode";

import { formatExpression, type FormatterDialect } from "./formatter/formatExpression";

const LANGUAGE_ID = "jmespath";
const FORMAT_COMMAND_ID = "jmespathFormatter.formatDocument";
const MAX_LINE_LENGTH_SETTING = "jmespathFormatter.maxLineLength";
const DIALECT_SETTING = "jmespathFormatter.dialect";

export function activate(context: vscode.ExtensionContext): void {
  const formattingProvider: vscode.DocumentFormattingEditProvider = {
    provideDocumentFormattingEdits(document: vscode.TextDocument): vscode.TextEdit[] {
      if (document.languageId !== LANGUAGE_ID) {
        return [];
      }

      const originalText = document.getText();
      if (originalText.trim().length === 0) {
        return [];
      }

      const maxLineLength = getConfiguredMaxLineLength(document);
      const dialect = getConfiguredDialect(document);

      try {
        const formatted = formatExpression(originalText, { maxLineLength, dialect });
        if (formatted === originalText) {
          return [];
        }

        const first = new vscode.Position(0, 0);
        const last = document.lineAt(document.lineCount - 1).range.end;
        return [vscode.TextEdit.replace(new vscode.Range(first, last), formatted)];
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        void vscode.window.showErrorMessage(`JMESPath formatter: could not format document (${message}).`);
        return [];
      }
    },
  };

  context.subscriptions.push(vscode.languages.registerDocumentFormattingEditProvider(LANGUAGE_ID, formattingProvider));

  const command = vscode.commands.registerCommand(FORMAT_COMMAND_ID, async () => {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== LANGUAGE_ID) {
      void vscode.window.showInformationMessage("Open a JMESPath document to run this formatter.");
      return;
    }

    await vscode.commands.executeCommand("editor.action.formatDocument");
  });

  context.subscriptions.push(command);
}

export function deactivate(): void {
  // Intentionally empty.
}

function getConfiguredMaxLineLength(document: vscode.TextDocument): number {
  const config = vscode.workspace.getConfiguration(undefined, document.uri);
  const maxLineLength = config.get<number>(MAX_LINE_LENGTH_SETTING, 100);
  if (typeof maxLineLength !== "number" || !Number.isFinite(maxLineLength) || maxLineLength < 40) {
    return 100;
  }
  return Math.floor(maxLineLength);
}

function getConfiguredDialect(document: vscode.TextDocument): FormatterDialect {
  const config = vscode.workspace.getConfiguration(undefined, document.uri);
  const value = config.get<string>(DIALECT_SETTING, "auto");
  if (value === "standard" || value === "roarpath" || value === "auto") {
    return value;
  }
  return "auto";
}
