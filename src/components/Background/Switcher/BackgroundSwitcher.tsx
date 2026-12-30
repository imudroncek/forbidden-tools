import { DateSpecificObject, getNextHoliday } from '../../../common/common';
import { Component } from 'preact';
import { NavigatorContext, NavigatorContextType } from '../../Navigator/Context/NavigatorContext';
import { NavigatorButton } from '../../Navigator/Button/NavigatorButton';
import { MdArrowBack, MdReplay } from 'react-icons/md';
import { Navigator } from '../../Navigator/Navigator';
import './BackgroundSwitcher.css';

interface Props {
    background: DateSpecificObject;
    switchBackground: (background: DateSpecificObject) => void;
}

/** Keep the existing unobstructed background preview and holiday cycling action. */
export class BackgroundSwitcher extends Component<Props> {
    static contextType = NavigatorContext;
    declare context: NavigatorContextType;

    componentDidMount() {
        this.registerActions(this.context.navigator?.current);
    }

    /** Put the return action next to the main navigator in both orientations. */
    private registerActions(navigator: Navigator | null | undefined) {
        if (!navigator) return;
        const actions = [
            <NavigatorButton label="Back to settings" onClick={() => navigator.navigateTo('settings')}><MdArrowBack /></NavigatorButton>,
            <NavigatorButton label="Next background" onClick={this.forceNextHoliday}><MdReplay /></NavigatorButton>
        ];
        navigator.setChildren(actions.reverse());
    }

    componentWillUnmount() {
        this.context.navigator?.current?.removeChildren();
    }

    private forceNextHoliday = () => this.props.switchBackground(getNextHoliday(this.props.background));

    render() { return <div class="background-preview" aria-label="Background image" />; }
}
