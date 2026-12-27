import { Component, ComponentChildren } from 'preact';
import { MdRefresh } from 'react-icons/md';
import { RuinResult } from '../../common/ruinModel';
import './RuinLayout.css';

interface LayoutProps {
    hidden?: boolean;
    header: ComponentChildren;
    illustration?: ComponentChildren;
    properties: ComponentChildren;
    buildings: ComponentChildren;
}

/** The saved detail and editor use exactly the same margins and scroll panes. */
export class RuinLayout extends Component<LayoutProps> {
    render() {
        return <main class="ruin-page-scroll ruin-layout scrollable" hidden={this.props.hidden}>
            <div class="ruin-actions">{this.props.header}</div>
            <section class="ruins-pane ruins-properties" aria-label="Ruin properties">
                <h2 class="ruins-pane-title">Ruin properties</h2>
                <div class="ruins-pane-cards">
                    {this.props.illustration}
                    {this.props.properties}
                </div>
            </section>
            <section class="ruins-pane ruins-buildings" aria-label="Buildings">
                <h2 class="ruins-pane-title">Buildings</h2>
                <div class="ruins-pane-cards">{this.props.buildings}</div>
            </section>
        </main>;
    }
}

interface CardProps {
    result: RuinResult;
    onReroll?: () => void;
    disabled?: boolean;
}

/** Render a result identically in both modes; only the editor has a reroll action. */
export class RuinResultCard extends Component<CardProps> {
    render() {
        const {result, onReroll, disabled} = this.props;
        return <article class={`result${onReroll ? '' : ' result-readonly'}`}>
            <h3 class="ruin-result-heading">{result.title}</h3>
            <div class="ruin-result-details">
                {result.detail.map((detail, index) => <p key={index}>{detail}</p>)}
            </div>
            {onReroll && <div class="ruin-result-footer">
                <button type="button" class="ruin-reroll" title="Reroll this result" aria-label={`Reroll ${result.title}`}
                    disabled={disabled} onClick={onReroll}><MdRefresh /></button>
            </div>}
        </article>;
    }
}
