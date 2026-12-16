import { describe, expect, test } from 'vitest';
import { LSPErrorCodes, Position, ResponseError } from 'vscode-languageserver';
import { URI } from 'vscode-uri';
import { Workspace } from '../autoit/Workspace';
import { RenameProvider } from './RenameProvider';

const source = `Local $foo = 1
ConsoleWrite($foo)
`;

// Inside "$foo" in "ConsoleWrite($foo)"
const referencePosition: Position = { line: 1, character: 15 };

const expectedEdits = [
    { newText: 'bar', range: { start: { line: 0, character: 7 }, end: { line: 0, character: 10 } } },
    { newText: 'bar', range: { start: { line: 1, character: 14 }, end: { line: 1, character: 17 } } },
];

function insertAtStart(workspace: Workspace, uri: URI, text: string): void {
    workspace.createOrUpdate(uri, {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
        text: text,
    });
}

function removeFromStart(workspace: Workspace, uri: URI, length: number): void {
    workspace.createOrUpdate(uri, {
        range: { start: { line: 0, character: 0 }, end: { line: 0, character: length } },
        text: '',
    });
}

function catchResponseError(callback: () => unknown): ResponseError {
    try {
        callback();
    } catch (error) {
        expect(error).toBeInstanceOf(ResponseError);

        return error as ResponseError;
    }

    throw new Error('Expected a ResponseError to be thrown');
}

describe('RenameProvider', () => {
    test('renames every occurrence of a variable', () => {
        const workspace = new Workspace();
        const uri = URI.file('/main.au3');

        workspace.createOrUpdate(uri, source);

        const provider = new RenameProvider(workspace);
        const textDocument = { uri: uri.toString() };

        expect(provider.prepareRename({ textDocument, position: referencePosition })).toEqual({
            range: { start: { line: 1, character: 13 }, end: { line: 1, character: 17 } },
            placeholder: 'foo',
        });

        expect(provider.rename({ textDocument, position: referencePosition, newName: 'bar' })).toEqual({
            changes: { [uri.toString()]: expectedEdits },
        });
    });

    test('refuses to rename while the document fails to parse', () => {
        const workspace = new Workspace();
        const uri = URI.file('/main.au3');

        workspace.createOrUpdate(uri, source);

        // "xx(Local $foo = 1" fails to parse, so the last valid AST is now stale
        insertAtStart(workspace, uri, 'xx(');

        expect(workspace.get(uri)?.hasSyntaxErrors()).toBe(true);

        const provider = new RenameProvider(workspace);
        const textDocument = { uri: uri.toString() };

        const prepareError = catchResponseError(() => provider.prepareRename({ textDocument, position: referencePosition }));

        expect(prepareError.code).toBe(LSPErrorCodes.RequestFailed);
        expect(prepareError.message).toBe('Cannot rename while main.au3 has syntax errors. Fix them and try again.');

        // The client may send a rename without a prepareRename first
        const renameError = catchResponseError(() => provider.rename({ textDocument, position: referencePosition, newName: 'bar' }));

        expect(renameError.code).toBe(LSPErrorCodes.RequestFailed);
        expect(renameError.message).toBe('Cannot rename while main.au3 has syntax errors. Fix them and try again.');
    });

    test('renames again once the syntax error is fixed', () => {
        const workspace = new Workspace();
        const uri = URI.file('/main.au3');

        workspace.createOrUpdate(uri, source);
        insertAtStart(workspace, uri, 'xx(');
        removeFromStart(workspace, uri, 3);

        expect(workspace.get(uri)?.hasSyntaxErrors()).toBe(false);

        const provider = new RenameProvider(workspace);

        expect(provider.rename({ textDocument: { uri: uri.toString() }, position: referencePosition, newName: 'bar' })).toEqual({
            changes: { [uri.toString()]: expectedEdits },
        });
    });

    test('refuses to rename while an include holding an occurrence fails to parse', () => {
        const workspace = new Workspace();
        const mainUri = URI.file('/main.au3');
        const includeUri = URI.file('/include.au3');

        workspace.createOrUpdate(mainUri, 'ConsoleWrite($shared)\n');
        workspace.createOrUpdate(includeUri, 'Global $shared = 1\n');
        workspace.dependencyGraph.setDependencies(mainUri.toString(), [includeUri.toString()]);

        const provider = new RenameProvider(workspace);

        // Inside "$shared" in "ConsoleWrite($shared)"
        const params = {
            textDocument: { uri: mainUri.toString() },
            position: { line: 0, character: 15 },
        };

        // The declaration in the include is part of the rename
        expect(provider.rename({ ...params, newName: 'renamed' })?.changes?.[includeUri.toString()]).toHaveLength(1);

        insertAtStart(workspace, includeUri, 'xx(');

        expect(workspace.get(mainUri)?.hasSyntaxErrors()).toBe(false);
        expect(workspace.get(includeUri)?.hasSyntaxErrors()).toBe(true);

        const prepareError = catchResponseError(() => provider.prepareRename(params));

        expect(prepareError.code).toBe(LSPErrorCodes.RequestFailed);
        expect(prepareError.message).toBe('Cannot rename while include.au3 has syntax errors. Fix them and try again.');

        const renameError = catchResponseError(() => provider.rename({ ...params, newName: 'renamed' }));

        expect(renameError.message).toBe('Cannot rename while include.au3 has syntax errors. Fix them and try again.');
    });

    test('names every file holding an occurrence that fails to parse', () => {
        const workspace = new Workspace();
        const mainUri = URI.file('/main.au3');
        const firstIncludeUri = URI.file('/first.au3');
        const secondIncludeUri = URI.file('/second.au3');

        workspace.createOrUpdate(mainUri, 'ConsoleWrite($shared)\n');
        workspace.createOrUpdate(firstIncludeUri, 'Global $shared = 1\n');
        workspace.createOrUpdate(secondIncludeUri, 'Global $shared = 2\n');
        workspace.dependencyGraph.setDependencies(mainUri.toString(), [firstIncludeUri.toString(), secondIncludeUri.toString()]);

        insertAtStart(workspace, firstIncludeUri, 'xx(');
        insertAtStart(workspace, secondIncludeUri, 'xx(');

        const provider = new RenameProvider(workspace);

        // Inside "$shared" in "ConsoleWrite($shared)"
        const position = { line: 0, character: 15 };

        const error = catchResponseError(() => provider.prepareRename({ textDocument: { uri: mainUri.toString() }, position }));

        expect(error.message).toBe('Cannot rename while first.au3, second.au3 have syntax errors. Fix them and try again.');
    });
});
