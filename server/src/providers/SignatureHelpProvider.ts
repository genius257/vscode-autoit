import { Connection, Disposable, Position, SignatureHelp, SignatureHelpParams } from 'vscode-languageserver';
import buildSignatureLabel from '../utils/signatureParams';
import { LocationRange, SyntaxError, type AutoIt3 } from 'autoit3-pegjs';
import * as PositionHelper from '../autoit/PositionHelper';
import * as Parser from '../autoit/Parser';
import Script, { Node, NodeFilterAction } from '../autoit/Script';
import AstWalker from '../autoit/AstWalker';
import Symbol from '../autoit/Symbol';
import BaseProvider, { CapabilityEntry } from './BaseProvider';

type WhereAstTypeEquals<T extends { type: string }, S extends string> =
    T extends { type: S } ? T : never;

type Writeable<T> = { -readonly [P in keyof T]: T[P] };

type CallExpressionNode = WhereAstTypeEquals<AutoIt3.CallExpression, 'CallExpression'>;

export class SignatureHelpProvider extends BaseProvider {
    protected declarator: AutoIt3.FunctionDeclaration | null = null;
    protected callExpression: CallExpressionNode | null = null;

    protected cache: CachedSignatureHelpState | undefined;

    public static override getCapabilities(): CapabilityEntry {
        return [
            'signatureHelpProvider',
            {
                triggerCharacters: [
                    '(',
                    ',',
                ],
                retriggerCharacters: [','],
                workDoneProgress: false,
            },
        ];
    }

    public override register(connection: Connection): Disposable {
        return connection.onSignatureHelp(this.resolveSignatureHelp.bind(this));
    }

    public resolveSignatureHelp(
        params: SignatureHelpParams,
    ): SignatureHelp | null {
        const uri = params.textDocument.uri;
        const script = this.workspace.get(uri);
        const revision = script?.getRevision();
        const hasSyntaxErrors = script?.hasSyntaxErrors() ?? false;
        const isRetrigger = params.context?.isRetrigger === true;

        /*
         * Cached AST nodes are only ever served for a retrigger on the same
         * document while the cache is fresh (or while stale only in a syntax
         * error state). Otherwise they are dropped, so a retrigger cannot
         * serve nodes from another document or a superseded revision.
         */
        if (!canReuseSignatureHelpCache(this.cache, uri, revision, hasSyntaxErrors, isRetrigger)) {
            this.callExpression = null;
            this.declarator = null;
        }

        this.cache = {
            uri,
            revision,
            hasSyntaxErrors,
        };

        const textDocumentUri = params.textDocument.uri;
        const position = params.position;

        if (script === undefined) {
            this.workspace.getConnection()?.console.error(
                `Could not find script for document: ${textDocumentUri}`,
            );

            return null;
        }

        let callExpression: CallExpressionNode | undefined;
        let declarator: AutoIt3.FunctionDeclaration | null = null;

        if (isRetrigger && this.callExpression !== null && this.declarator !== null && hasSyntaxErrors) {
            callExpression = this.callExpression;
            declarator = this.declarator;
        } else {
            const nodesAt = script.getNodesAt(position);

            if (nodesAt.length === 0) {
                return null;
            }

            callExpression = nodesAt.reverse().find((node): node is WhereAstTypeEquals<AutoIt3.CallExpression, 'CallExpression'> => node.type === 'CallExpression' && PositionHelper.isPositionWithinLocationRange(position, node.location));

            if (callExpression === undefined) {
                return null;
            }

            if (callExpression.callee.type !== 'Identifier') {
                return null;
            }

            this.callExpression = callExpression;

            // Use the new Symbol system to find the function declaration
            const callee = callExpression.callee;
            const symbolKey = Symbol.getNodeName(callee);
            const symbol = this.workspace.resolveSymbolForNode(callee, symbolKey);

            if (symbol === undefined) {
                return null;
            }

            for (const declaration of symbol.getDeclarations()) {
                if (
                    declaration.type === 'Identifier' &&
                    declaration.name.toLowerCase() === callee.name.toLowerCase()
                ) {
                    // Find the actual function declaration node from the script
                    const functionScript = this.workspace.get(declaration.location.source);

                    if (functionScript !== undefined) {
                        const functionNode = functionScript.getNodesAt(
                            declaration.location.start.line,
                            declaration.location.start.column,
                        ).find((node): node is AutoIt3.FunctionDeclaration => {
                            return node.type === 'FunctionDeclaration' &&
                                node.id.name.toLowerCase() === callee.name.toLowerCase();
                        });

                        if (functionNode !== undefined) {
                            declarator = functionNode;
                        }
                    }

                    break;
                }
            }

            if (declarator === null) {
                return null;
            }

            this.declarator = declarator;
        }

        const callExpressionHelper = new CallExpressionHelper(callExpression, script);

        // If there is a syntax error, we try to patch and re-parse the relevant text
        if (hasSyntaxErrors) {
            try {
                callExpressionHelper.tryAndFixMissingArguments();
            } catch (error) {
                if (error instanceof UnfixableCallExpressionError) {
                    // Failed to fix expression, we cannot give signature help, and will return early.
                    return null;
                }

                throw error;
            }
        }

        if (!callExpressionHelper.isPositionWithinCallExpression(position)) {
            return null;
        }

        const resolvedExpression: CallExpressionNode = callExpressionHelper.shadowExpression ?? callExpression;

        if (resolvedExpression.callee.type !== 'Identifier') {
            return null;
        }

        const activeParameterIndex = callExpressionHelper.getParameterIndexFromPosition(position);

        const signatureLabel = buildSignatureLabel(
            declarator.id.name,
            Parser.AstArrayToStringArray(declarator.params),
        );

        return {
            activeSignature: 0,
            activeParameter: activeParameterIndex,
            signatures: [
                {
                    label: signatureLabel.label,
                    documentation: resolvedExpression.callee.name,
                    parameters: declarator.params.map((parameter: AutoIt3.FormalParameter, parameterIndex: number) => ({
                        label: signatureLabel.parameterRanges[parameterIndex] ?? [
                            signatureLabel.label.length,
                            signatureLabel.label.length,
                        ],
                        documentation: undefined,
                    })),
                },
            ],
        };
    }
}

class CallExpressionHelper {
    public expression: CallExpressionNode;
    public shadowExpression: CallExpressionNode | null = null;
    public shadowExpressionText: string | null = null;
    public shadowExpressionOffset: number = 0;

    // Array to hold shadow values for missing arguments
    public shadowValues: LocationRange[] = [];
    public script: Script;
    public text: string;

    public constructor(callExpression: CallExpressionNode, script: Script) {
        this.expression = callExpression;
        this.script = script;
        this.text = script.getText();
    }

    public validateCallExpression(callExpressionText: string): SyntaxError | boolean {
        try {
            const ast = Parser.parse(callExpressionText, this.expression.location.source.toString());

            const matches: Node[] = [];
            AstWalker.filterNestedNodes(ast.body, (node) => {
                return node.type === 'CallExpression' ? NodeFilterAction.StopPropagation : NodeFilterAction.Skip;
            }, matches);

            const expression = matches.length === 0 ? matches[0] : matches.find((node) => node.location.start.line === 1 && node.location.start.column === this.expression.location.start.column);

            if (expression === undefined) {
                return false;
            }

            if (expression.type !== 'CallExpression') {
                return false;
            }

            this.shadowExpression = expression;

            return true;
        } catch (error) {
            if (!Parser.isSyntaxError(error)) {
                throw error;
            }

            return error;
        }
    }

    // method to fix the call expression by inserting shadow values
    public tryAndFixMissingArguments() {
        const lines = this.text.split('\n');

        let callExpressionText = lines.slice(this.expression.location.start.line - 1, this.expression.location.end.line).join('\n');

        const attempts = 255; // Limit attempts to prevent infinite loops

        for (let i = 0; i < attempts; i++) {
            const validation = this.validateCallExpression(callExpressionText);

            if (validation === true) {
                this.shadowExpressionText = callExpressionText;
                this.shadowExpressionOffset = lines.slice(0, this.expression.location.start.line - 1).join('\n').length + (this.expression.location.start.line > 1 ? 1 : 0); // +1 to account for the newline character

                return;
            }

            if (validation === false) {
                throw new UnfixableCallExpressionError('Invalid call expression: ' + this.expression.location.source.toString());
            }

            switch (validation.found) {
                case ')':
                case ',':
                    // We expect this is a missing value in the call expression. We will add shadow values and re-parse
                    callExpressionText = callExpressionText.slice(0, validation.location.start.offset) + '1' + callExpressionText.slice(validation.location.start.offset);
                    this.shadowValues.push({
                        start: {
                            line: validation.location.start.line,
                            column: validation.location.start.column,
                            offset: validation.location.start.offset,
                        },
                        end: {
                            line: validation.location.start.line,
                            column: validation.location.start.column + 1,
                            offset: validation.location.start.offset + 1,
                        },
                        source: this.expression.location.source,
                    });

                    break;
                default:
                    // The call expression might be within another thing, so we try to cut the text and re-parse 🙏
                    callExpressionText = callExpressionText.slice(0, validation.location.start.offset);
            }
        }

        throw new UnfixableCallExpressionError(`Failed to fix call expression after ${attempts} attempts: ${this.expression.location.source.toString()}`);
    }

    public getParameterLocations(): LocationRange[] {
        const callExpression = this.shadowExpression ?? this.expression;
        const text = this.shadowExpressionText ?? this.text;

        const callArguments: LocationRange[] = [];

        const start = callExpression.callee.location.start;
        const end = callExpression.location.end;

        for (let index = 0; index < callExpression.arguments.length; index++) {
            const previousEndLocation = callExpression.arguments[index - 1]?.location.end ?? start;
            // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
            const currentCallArgument = callExpression.arguments[index]!;
            const nextCallArgument = callExpression.arguments[index + 1]?.location.start ?? end;

            const before = text.slice(previousEndLocation.offset, currentCallArgument.location.start.offset);
            const after = text.slice(currentCallArgument.location.end.offset, nextCallArgument.offset);

            let beforeDividerIndex = before.indexOf(',');

            if (beforeDividerIndex === -1) {
                beforeDividerIndex = before.indexOf('(');

                if (beforeDividerIndex === -1) {
                    throw new Error('Unreachable');
                }
            }

            beforeDividerIndex += 1;

            let afterDividerIndex = after.indexOf(',');

            if (afterDividerIndex === -1) {
                afterDividerIndex = after.indexOf(')');

                if (afterDividerIndex === -1) {
                    throw new Error('Unreachable');
                }
            }

            afterDividerIndex -= 1;

            const location = structuredClone(currentCallArgument.location) as Writeable<LocationRange>;

            // function to re-calculate column, if lastIndexOf newline is -1
            const calculateColumn = (text: string, column: number): number => {
                const lastNewLineIndex = text.lastIndexOf('\n');

                return lastNewLineIndex === -1 ? column : text.length - lastNewLineIndex;
            };

            const startLocationText = text.slice(previousEndLocation.offset, previousEndLocation.offset + beforeDividerIndex); // This is just to ensure the text is sliced correctly
            const endLocationText = text.slice(currentCallArgument.location.end.offset, nextCallArgument.offset + afterDividerIndex); // This is just to ensure the text is sliced correctly

            location.start = {
                line: previousEndLocation.line,
                column: calculateColumn(startLocationText, previousEndLocation.column + beforeDividerIndex),
                offset: this.shadowExpressionOffset + previousEndLocation.offset + beforeDividerIndex,
            };

            location.end = {
                line: nextCallArgument.line,
                column: calculateColumn(endLocationText, nextCallArgument.column + afterDividerIndex),
                offset: this.shadowExpressionOffset + nextCallArgument.offset + afterDividerIndex,
            };

            callArguments.push(location);
        }

        return callArguments;
    }

    public getParameterIndexFromPosition(position: Position): number {
        const callArguments = this.getParameterLocations();

        if (callArguments.length === 0) {
            // find the locationrange between start and end parentheses
            const start = this.expression.callee.location.start;
            const end = this.expression.location.end;

            // locationrange start is based on index of "(" follwing start
            const startOffset = this.text.indexOf('(', start.offset) + 1; // +2 to move past the "("

            // locationrange end is based on index of ")" before end
            const endOffset = this.text.lastIndexOf(')', end.offset); // +1 to include the ")"

            const locationRange: LocationRange = {
                start: PositionHelper.offsetToLocation(startOffset, this.text),
                end: PositionHelper.offsetToLocation(endOffset, this.text),
                source: this.expression.location.source,
            };

            return PositionHelper.isPositionWithinLocationRange(position, locationRange) ? 0 : -1; // If position is within the parentheses, return 0, otherwise -1
        }

        // Cursor offset in the text
        const offset = PositionHelper.positionToOffset(position, this.text);

        /**
         * offset shift to account for shadow values
         * This is used to adjust the offset when shadow values are present
         */
        let offsetShift = 0;

        for (const callArgument of callArguments) {
            let shiftedOffset = offset + offsetShift;

            const isShadowValue = this.shadowValues.some((shadowValue) => shadowValue.start.offset + this.shadowExpressionOffset === callArgument.start.offset && shadowValue.end.offset + this.shadowExpressionOffset === callArgument.end.offset);

            if (isShadowValue && shiftedOffset >= callArgument.start.offset) {
                const diff = callArgument.end.offset - callArgument.start.offset;
                offsetShift += diff; // Adjust the offset shift for shadow values
                shiftedOffset += diff; // Adjust the shifted offset for shadow values
            }

            if (shiftedOffset >= callArgument.start.offset && shiftedOffset <= callArgument.end.offset) {
                // If the offset is before the start of the call argument, we can return the index
                return callArguments.indexOf(callArgument);
            }
        }

        return -1; // Not found
    }

    public isPositionWithinCallExpression(position: Position): boolean {
        if (this.shadowExpression === null) {
            return PositionHelper.isPositionWithinLocationRange(position, this.expression.location);
        }

        const offset = PositionHelper.positionToOffset(position, this.script.getText());

        const shadowValuesOffset = this.shadowValues.reduce((acc, shadowValue) => {
            return acc + (shadowValue.end.offset - shadowValue.start.offset);
        }, 0);

        return this.shadowExpression.location.start.offset + this.shadowExpressionOffset <= offset &&
            this.shadowExpression.location.end.offset + this.shadowExpressionOffset - shadowValuesOffset >= offset;
    }
}

export class UnfixableCallExpressionError extends Error {
    public constructor(message: string) {
        super(message);
        this.name = 'UnfixableCallExpressionError';

        // restore prototype chain
        const actualProto = new.target.prototype;
        Object.setPrototypeOf(this, actualProto);
    }
}

/**
 * Freshness metadata for the signature help state cached on the
 * `SignatureHelpProvider` instance.
 */
export type CachedSignatureHelpState = {
    uri: string,

    /** Script revision the cached state was created against */
    revision: number | undefined,

    /** Whether the document had syntax errors when the cache was filled */
    hasSyntaxErrors: boolean,
};

/**
 * Determines whether the cached signature help state may be reused for this
 * request.
 *
 * The instance holds AST nodes that may have been replaced by an incremental
 * update. They may only be reused while the cache is known to be fresh (same
 * document, no edits since), or while the document is in a syntax error
 * state, where serving the last valid parse is intentional.
 */
export function canReuseSignatureHelpCache(
    cached: CachedSignatureHelpState | undefined,
    uri: string,
    revision: number | undefined,
    hasSyntaxErrors: boolean,
    isRetrigger: boolean,
): boolean {
    if (!isRetrigger || cached?.uri !== uri) {
        return false;
    }

    const staleIsAcceptable = hasSyntaxErrors && cached.hasSyntaxErrors;

    return cached.revision === revision || staleIsAcceptable;
}
