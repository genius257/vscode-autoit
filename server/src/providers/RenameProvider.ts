import { Connection, Disposable, LSPErrorCodes, PrepareRenameParams, Range, RenameParams, ResponseError, WorkspaceEdit } from 'vscode-languageserver';
import { URI, Utils } from 'vscode-uri';
import BaseProvider, { CapabilityEntry } from './BaseProvider';
import Symbol, { Node } from '../autoit/Symbol';
import { locationRangeToRange } from '../autoit/PositionHelper';
import { AutoIt3 } from 'autoit3-pegjs';

export class RenameProvider extends BaseProvider {
    public static override getCapabilities(): CapabilityEntry {
        return [
            'renameProvider',
            {
                prepareProvider: true,
            },
        ];
    }

    public override register(connection: Connection): Disposable {
        const disposable: Disposable[] = [
            connection.onPrepareRename(this.prepareRename.bind(this)),
            connection.onRenameRequest(this.rename.bind(this)),
        ];

        return Disposable.create(() => {
            disposable.forEach((disposable) => {
                disposable.dispose();
            });
        });
    }

    public prepareRename(params: PrepareRenameParams): Range | {
        range: Range,
        placeholder: string,
    } | {
        defaultBehavior: boolean,
    } | undefined | null {
        const script = this.workspace.get(params.textDocument.uri);

        if (script === undefined) {
            return null;
        }

        if (script.hasSyntaxErrors()) {
            throw this.createSyntaxErrorResponse(params.textDocument.uri);
        }

        const nodesAt = script.getNodesAt(params.position);
        const identifierAtPos = nodesAt.reverse().find((node): node is Exclude<Node, AutoIt3.Macro> => node.type === 'Identifier' || node.type === 'VariableIdentifier' || node.type === 'SyntheticIdentifier' || node.type === 'SyntheticVariableIdentifier');

        if (identifierAtPos === undefined) {
            return null;
        }

        const symbolKey = Symbol.getNodeName(identifierAtPos);

        const symbol = this.workspace.resolveSymbolForNode(identifierAtPos, symbolKey);

        if (symbol === undefined) {
            return null;
        }

        if (Array.from(symbol.getDeclarations()).some((node) => node.location.source.toString().startsWith('autoit3doc:'))) {
            return null;
        }

        this.assertOccurrencesParse(symbol);

        return {
            range: locationRangeToRange(identifierAtPos.location),
            placeholder: identifierAtPos.name,
        };
    }

    public rename(params: RenameParams): WorkspaceEdit | null | undefined {
        const script = this.workspace.get(params.textDocument.uri);

        if (script === undefined) {
            return null;
        }

        if (script.hasSyntaxErrors()) {
            throw this.createSyntaxErrorResponse(params.textDocument.uri);
        }

        const nodesAt = script.getNodesAt(params.position);
        const identifierAtPos = nodesAt.reverse().find((node): node is Exclude<Node, AutoIt3.Macro> => node.type === 'Identifier' || node.type === 'VariableIdentifier' || node.type === 'SyntheticIdentifier' || node.type === 'SyntheticVariableIdentifier');

        if (identifierAtPos === undefined) {
            return null;
        }

        const symbolKey = Symbol.getNodeName(identifierAtPos);

        const symbol = this.workspace.resolveSymbolForNode(identifierAtPos, symbolKey);

        if (symbol === undefined) {
            return null;
        }

        this.assertOccurrencesParse(symbol);

        const workspaceEdit: WorkspaceEdit = {
            changes: {},
        };

        const affected: ReadonlySet<Node>[] = [
            symbol.getDeclarations(),
            symbol.getAssignments(),
            symbol.getReferences(),
        ];

        affected.forEach((symbols) => {
            symbols.forEach((node) => {
                // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
                const fileChanges = workspaceEdit.changes![node.location.source.toString()] ??= [];

                const range = locationRangeToRange(node.location);

                switch (node.type) {
                    case 'VariableIdentifier':
                        // preserves the leading '$'
                        range.start.character += 1;

                        break;
                    case 'SyntheticIdentifier':
                    case 'SyntheticVariableIdentifier':
                        range.start.character += 1;
                        range.end.character -= 1;

                        break;
                }

                fileChanges.push({
                    newText: params.newName,
                    range: range,
                });
            });
        });

        return workspaceEdit;
    }

    /**
     * Throws when any file holding an occurrence of the symbol fails to parse.
     * The occurrences come from that file's last valid AST, so their locations may no longer match the text.
     */
    protected assertOccurrencesParse(symbol: Symbol): void {
        const failingUris = new Set<string>();

        for (const nodes of [
            symbol.getDeclarations(),
            symbol.getAssignments(),
            symbol.getReferences(),
        ]) {
            for (const node of nodes) {
                const uri = node.location.source.toString();

                if (this.workspace.get(uri)?.hasSyntaxErrors() === true) {
                    failingUris.add(uri);
                }
            }
        }

        if (failingUris.size > 0) {
            throw this.createSyntaxErrorResponse(...failingUris);
        }
    }

    protected createSyntaxErrorResponse(...uris: string[]): ResponseError {
        const names = uris.map((uri) => Utils.basename(URI.parse(uri)));

        return new ResponseError(
            LSPErrorCodes.RequestFailed,
            `Cannot rename while ${names.join(', ')} ${names.length === 1 ? 'has' : 'have'} syntax errors. Fix them and try again.`,
        );
    }
}
