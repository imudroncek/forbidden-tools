import { DateSpecificObject, getNextHoliday } from '../../../common/common';
import { Component } from 'preact';
import { NavigatorContext, NavigatorContextType } from '../../Navigator/Context/NavigatorContext';
import { NavigatorButton, NavigatorButtonSize } from '../../Navigator/Button/NavigatorButton';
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
        this.registerActions(this.context.small?.current, NavigatorButtonSize.SMALL);
        this.registerActions(this.context.large?.current, NavigatorButtonSize.LARGE);
    }

    /** Put the return action next to the main navigator in both orientations. */
    private registerActions(navigator: Navigator | null | undefined, size: NavigatorButtonSize) {
        if (!navigator) return;
        const actions = [
            <NavigatorButton size={size} label="Back to settings" onClick={() => navigator.navigateTo('settings')}><MdArrowBack /></NavigatorButton>,
            <NavigatorButton size={size} label="Next background" onClick={this.forceNextHoliday}><MdReplay /></NavigatorButton>
        ];
        navigator.setChildren(size === NavigatorButtonSize.SMALL ? actions.reverse() : actions);
    }

    componentWillUnmount() {
        this.context.small?.current?.removeChildren();
        this.context.large?.current?.removeChildren();
    }

    private forceNextHoliday = () => this.props.switchBackground(getNextHoliday(this.props.background));

    render() { return <div class="background-preview" aria-label="Background image" />; }
}
