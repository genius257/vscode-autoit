import { Connection, Disposable, ServerCapabilities } from 'vscode-languageserver';
import { Workspace } from '../autoit/Workspace';

type CapabilityKey = Exclude<keyof ServerCapabilities, 'experimental'>;

export type CapabilityEntry = {
    readonly [K in CapabilityKey]: readonly [K, ServerCapabilities[K]];
}[CapabilityKey];

export default abstract class BaseProvider {
    protected workspace: Workspace;

    public constructor(workspace: Workspace) {
        this.workspace = workspace;
    }

    /**
     * Declares the single ServerCapabilities entry this provider advertises.
     * Throws by default, so an unregistered capability fails loudly in tests.
     */
    public static getCapabilities(): CapabilityEntry {
        throw new Error(`${this.name} does not declare its server capabilities`);
    }

    public abstract register(connection: Connection): Disposable;
}
