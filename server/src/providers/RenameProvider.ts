import { Connection, Disposable, PrepareRenameParams, Range, RenameParams, WorkspaceEdit } from 'vscode-languageserver';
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
}
