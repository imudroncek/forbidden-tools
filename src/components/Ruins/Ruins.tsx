import './Ruins.css'
import bundledRuins from '../../../external/ruins.json';

import { MdClear, MdReplay, MdRefresh, MdSave } from 'react-icons/md'
import { Popup } from '../Popup/Popup';
import { RuinName } from '../RuinName/RuinName';
import { ProgressOverlay } from '../ProgressOverlay/ProgressOverlay';
import { Component, JSX } from 'preact';
import { NavigatorContext } from '../Navigator/Context/NavigatorContext';
import { Navigator } from '../Navigator/Navigator';
import { NavigatorButton, NavigatorButtonSize } from '../Navigator/Button/NavigatorButton';
import { RuinResult, copyResults, nextRuinName, takeRuinForEditing } from '../../common/ruinModel';
import { getRuin, listRuins, newRuin, saveRuin } from '../../common/ruinStorage';

const DICE_TYPE = {
    D66: "D66",
    D6: "D6"
}

const ROLL_TYPE = {
    MAIN: "MAIN",
    SUB: "SUB"
}

type AdditionalRoll = {
    number: number;
    id: number;
}

type RuinsData = { 
    roll: { 
        from: number; 
        to: number; 
    }; 
    info: string | null; 
    additionalRoll: AdditionalRoll | null; 
}

type RuinsSection = { 
    id: number;
    type: string;
    description: string | null; 
    dice: string; 
    data: RuinsData[]
}

interface Props {}

interface State {
    overlay: boolean;
    ruins: RuinsSection[];
    result: RuinResult[];
    name: string;
    savedId?: string;
    status: string;
    busy: boolean;
    savePopup: boolean;
}

export class Ruins extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            overlay: false,
            ruins: bundledRuins,
            result: [], name: "", status: "", busy: false, savePopup: false
        }
    }

    static contextType = NavigatorContext;
    private mounted = false;

    private tablesReady: Promise<void> = Promise.resolve();

    componentDidMount() {
        this.mounted = true;
        this.tablesReady = this.refreshTables();
        const saved = takeRuinForEditing();
        if (saved) {
            // Editing an existing ruin must never reroll its stored results.
            this.setState({result: copyResults(saved.results), name: saved.name, savedId: saved.id});
        } else {
            // Entering from the collection's plus button starts a new draft immediately.
            void this.generateRuin();
        }
    }

    /** Fetch the current tables, keeping the bundled copy available offline. */
    private async refreshTables() {
        try {
            const ruins = await this.fetchRuinsFile();
            if (this.mounted && Array.isArray(ruins) && ruins.some(section => section.type === ROLL_TYPE.MAIN)) {
                this.setState({ruins});
            }
        } catch (error) {
            console.error(error);
        }
    }

    componentDidUpdate(_previousProps: Readonly<Props>, previousState: Readonly<State>) {
        if (previousState.overlay !== this.state.overlay || previousState.busy !== this.state.busy ||
            Boolean(previousState.result.length) !== Boolean(this.state.result.length) ||
            previousState.savedId !== this.state.savedId) {
            if (this.state.result.length && !this.state.overlay) this.addExtraButtons();
            else this.removeExtraButtons();
        }
    }

    componentWillUnmount() {
        this.mounted = false;
        this.removeExtraButtons();
    }

    delay(ms: number) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    discardRuin() {
        // The collection is the only landing page for the ruin tool.
        this.context.large?.current?.navigateTo('saved-ruins');
    }

    removeExtraButtons() {
        const smallNavigator: Navigator = this.context.small.current;
        const largeNavigator: Navigator = this.context.large.current;
        smallNavigator?.removeChildren();
        largeNavigator?.removeChildren();
    }

    addExtraButtons() {
        const smallNavigator: Navigator = this.context.small.current;
        const largeNavigator: Navigator = this.context.large.current;
        const actions = (size: NavigatorButtonSize) => [
            <NavigatorButton size={size} label="Regenerate ruin" disabled={this.state.busy} onClick={() => this.reGenerateRuin()}><MdReplay /></NavigatorButton>,
            <NavigatorButton size={size} label="Discard ruin" disabled={this.state.busy} onClick={() => this.discardRuin()}><MdClear /></NavigatorButton>,
            <NavigatorButton size={size} label="Save ruin" disabled={this.state.busy} onClick={() => {
                if (this.state.savedId) this.setState({savePopup: true, status: ""});
                else void this.persist(false);
            }}><MdSave /></NavigatorButton>
        ];
        smallNavigator?.setChildren(actions(NavigatorButtonSize.SMALL).reverse());
        largeNavigator?.setChildren(actions(NavigatorButtonSize.LARGE));
    }

    async reGenerateRuin() {
        this.removeExtraButtons();
        await this.generateRuin();
    }

    async generateRuin() {
        if (this.state.busy || this.state.overlay) return;
        const startedAt = Date.now();
        this.setState({overlay: true, status: ""});
        try {
            if (!this.state.name) {
                let name = "Ruin #1";
                try { name = nextRuinName(await listRuins()); }
                catch { /* The draft remains usable if local storage is unavailable. */ }
                if (!this.mounted) return;
                this.setState({name});
            }
            // Let the existing five-second animation cover the initial table fetch.
            // If the request fails, refreshTables retains the bundled data.
            await this.tablesReady;
            if (!this.mounted) return;
            if (this.state.ruins.length) {
                this.processRuins();
            } else {
                this.setState({status: "Could not load ruin tables."});
            }
        } catch (error) {
            console.error(error);
            if (this.mounted) this.setState({status: "Could not generate the ruin."});
        } finally {
            await this.delay(Math.max(0, 5000 - (Date.now() - startedAt)));
            if (this.mounted) this.setState({overlay: false});
        }
    }

    /** Generate a property and its dependent results. Size also creates buildings. */
    private generateProperty(section: RuinsSection): RuinResult[] {
        const result: RuinResult = {kind: "property", sectionId: section.id, title: section.description ?? "", detail: []};
        const roll = this.roll(1, section.dice);
        const data = section.data.find(data => data.roll.from <= roll && data.roll.to >= roll);
        if (!data) return [result];
        if (data.info !== null) result.detail.push(data.info);
        if (!data.additionalRoll) return [result];
        if (section.id === 5) {
            const count = this.getNumberOfBuildings(data.additionalRoll.number);
            return [result, ...Array.from({length: count}, (_, index) => this.generateBuilding(index + 1))];
        }
        this.processSubRoll(result, data.additionalRoll, false);
        return [result];
    }

    processRuins() {
        this.setState({result: this.state.ruins.filter(section => section.type === ROLL_TYPE.MAIN)
            .flatMap(section => this.generateProperty(section)), status: ""});
    }

    private generateBuilding(number: number): RuinResult {
        const result: RuinResult = {kind: "building", sectionId: 6, title: `Building ${number}`, detail: []};
        this.processSubRoll(result, {number: 1, id: 6}, false);
        this.processSubRoll(result, {number: 1, id: 7}, true);
        this.processSubRoll(result, {number: 1, id: 8}, true);
        return result;
    }

    /** Reroll only this card. Changing the size replaces its dependent building list. */
    private reroll(result: RuinResult) {
        const index = this.state.result.indexOf(result);
        if (index < 0) return;
        const results = [...this.state.result];
        if (result.kind === "building") {
            const number = results.slice(0, index + 1).filter(item => item.kind === "building").length;
            results[index] = this.generateBuilding(number);
        } else {
            const section = this.state.ruins.find(item => item.id === result.sectionId);
            if (!section) return;
            if (section.id === 5) {
                const withoutBuildings = results.filter(item => item.kind !== "building");
                const sizeIndex = withoutBuildings.indexOf(result);
                withoutBuildings.splice(sizeIndex, 1, ...this.generateProperty(section));
                this.setState({result: withoutBuildings, status: ""});
                return;
            } else {
                results.splice(index, 1, ...this.generateProperty(section));
            }
        }
        this.setState({result: results, status: ""});
    }

    private async persist(update: boolean) {
        if (this.state.busy) return;
        const name = this.state.name.trim();
        if (!name) { this.setState({status: "Enter a name first."}); return; }
        this.setState({busy: true, status: ""});
        try {
            const results = copyResults(this.state.result);
            const existing = update && this.state.savedId ? await getRuin(this.state.savedId) : undefined;
            if (update && !existing) throw new Error("The original ruin was deleted. Save as new instead.");
            const ruin = existing ? {...existing, name, results, updatedAt: Date.now()} : newRuin(name, results);
            await saveRuin(ruin);
            this.setState({savedId: ruin.id, status: "Ruin saved.", savePopup: false});
        } catch (error) {
            this.setState({status: error instanceof Error ? error.message : "Could not save the ruin."});
        } finally {
            this.setState({busy: false});
        }
    }

    private getNumberOfBuildings(number: number) {
        return this.roll(number, DICE_TYPE.D6);
    }

    private processSubRoll(result: RuinResult, additionalRoll: AdditionalRoll, addDescriptions: boolean) {
        this.state.ruins.forEach(section => {
            if (section.id === additionalRoll.id) {
                for (let i = 0; i < additionalRoll.number; i++) {
                    const roll = this.roll(1, section.dice);
                    section.data.forEach((data: RuinsData) => {
                        if (data.roll.from <= roll && data.roll.to >= roll) {
                            if (data.info !== null) {
                                addDescriptions ? result.detail.push(`${section.description}: ${data.info}`) : result.detail.push(data.info);
                            }
                            if (data.additionalRoll !== null) {
                                this.processSubRoll(result, data.additionalRoll, addDescriptions);
                            }
                        }
                    });
                }
            }
        });
    }

    async fetchRuinsFile() {
        const url = "https://raw.githubusercontent.com/imudroncek/forbidden-tools/refs/heads/master/external/ruins.json";
        const response = await fetch(url, {signal: AbortSignal.timeout(5000)});
        if (!response.ok) throw new Error("Could not load ruin tables.");
        return await response.json();
    }

    private roll(number: number, dice: string) {
        let count = 0;
        for (let i = 0; i < number; i++) {
            if (dice === DICE_TYPE.D66) {
                count += this.rollD66();
            } else if (dice === DICE_TYPE.D6) {
                count += this.rollD6();
            } else {
                throw(`Unexpected dice type [${dice}].`);
            }
        }
        return count;
    }

    private rollD66() {
        const A = Math.floor(Math.random() * 6) + 1;
        const B = Math.floor(Math.random() * 6) + 1;
        return (A * 10) + B;
    }

    private rollD6() {
        return Math.floor(Math.random() * 6) + 1;
    }

    /** Keep the reroll action at the bottom right, independently of the title length. */
    private getDetail(result: RuinResult) {
        return <>
            <h3 class="ruin-result-heading">{result.title}</h3>
            <div class="ruin-result-details">
                {result.detail.map((detail, index) => <p key={index}>{detail}</p>)}
            </div>
            <div class="ruin-result-footer">
                <button type="button" class="ruin-reroll" title="Reroll this result" aria-label={`Reroll ${result.title}`}
                    disabled={this.state.busy || !this.state.ruins.length} onClick={() => this.reroll(result)}><MdRefresh /></button>
            </div>
        </>;
    }

    /** Displays results of one kind without changing how they are generated. */
    private getResults(kind: RuinResult["kind"]): JSX.Element[] {
        return this.state.result
            .filter(result => result.kind === kind)
            .map((result, index) => (
                <div class="result" key={index}>
                    {this.getDetail(result)}
                </div>
            ));
    }

    render() {
        return (
            <div class={"ruins background-blur bellefair-regular"}>
                <ProgressOverlay visible={this.state.overlay} />
                {!this.state.result.length && !this.state.overlay && this.state.status && <div class="ruin-generation-error">
                    <p role="status">{this.state.status}</p>
                    <button onClick={() => this.discardRuin()}>Back to saved ruins</button>
                </div>}
                <div hidden={this.state.result.length === 0 || this.state.overlay} class={"scrollable"}>
                    <div class="ruin-actions">
                        <RuinName name={this.state.name} disabled={this.state.busy} onRename={name => this.setState({name, status: ""})} />
                        {this.state.status && !this.state.savePopup && <p role="status">{this.state.status}</p>}
                    </div>
                    <section class="ruins-pane ruins-properties" aria-label="Ruin properties">
                        <h2 class="ruins-pane-title">Ruin properties</h2>
                        <div class="ruins-pane-cards">
                            {this.getResults("property")}
                        </div>
                    </section>
                    <section class="ruins-pane ruins-buildings" aria-label="Buildings">
                        <h2 class="ruins-pane-title">Buildings</h2>
                        <div class="ruins-pane-cards">
                            {this.getResults("building")}
                        </div>
                    </section>
                </div>
                {this.state.savePopup && <Popup title="Save ruin" busy={this.state.busy} onClose={() => this.setState({savePopup: false})}>
                    <p>Update the saved ruin or create a separate copy?</p>
                    {this.state.status && <p role="status">{this.state.status}</p>}
                    <div class="popup-actions">
                        <button disabled={this.state.busy} onClick={() => void this.persist(false)}>Save as new</button>
                        <button disabled={this.state.busy} onClick={() => void this.persist(true)}>Update saved ruin</button>
                    </div>
                </Popup>}
            </div>
        );
    }
}
