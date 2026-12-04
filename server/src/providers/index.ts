import BaseProvider from './BaseProvider';
import { CodeLensProvider } from './CodeLensProvider';
import { CompletionItemProvider } from './CompletionItemProvider';
import { DefinitionProvider } from './DefinitionProvider';
import { DocumentHighlightProvider } from './DocumentHighlightProvider';
import { DocumentLinkProvider } from './DocumentLinkProvider';
import { DocumentSymbolProvider } from './DocumentSymbolProvider';
import { HoverProvider } from './HoverProvider';
import { ReferencesProvider } from './ReferencesProvider';
import { RenameProvider } from './RenameProvider';
import { SignatureHelpProvider } from './SignatureHelpProvider';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Constructor<T> = new (...args: any[]) => T;

export default [
    CodeLensProvider,
    CompletionItemProvider,
    DefinitionProvider,
    DocumentHighlightProvider,
    DocumentLinkProvider,
    DocumentSymbolProvider,
    HoverProvider,
    ReferencesProvider,
    RenameProvider,
    SignatureHelpProvider,
] as const satisfies Constructor<BaseProvider>[];
