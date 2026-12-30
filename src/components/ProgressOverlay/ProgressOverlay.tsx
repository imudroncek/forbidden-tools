import { Component } from 'preact';
import './ProgressOverlay.css';
import { RuneCircle } from './RuneCircle';

interface Props {
    visible: boolean;
}

/** Show the rune-circle animation while the generator prepares its results. */
export class ProgressOverlay extends Component<Props> {
    render() {
        return (
            <div hidden={!this.props.visible} class="overlay bellefair-regular" role="status">
                <div class="conjuring-content">
                    <RuneCircle />
                    <p>Conjuring</p>
                </div>
            </div>
        );
    }
}
