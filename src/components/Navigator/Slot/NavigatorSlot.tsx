import { Component, VNode } from 'preact';
import { NavigatorButton } from '../Button/NavigatorButton';

import './NavigatorSlot.css'

interface Props {
    type: NavigatorSlotType;
    children?: VNode<NavigatorButton>[];
}

interface State {
    children: VNode<NavigatorButton>[];
}

export enum NavigatorSlotType {
    MAIN,
    EXTRA
}

export class NavigatorSlot extends Component<Props, State> {
    constructor(props: Props) {
        super(props);
        this.state = {
            children: props.children === undefined ? [] : props.children
        }
    }

    /** Replace a contextual action set atomically, including when switching selections. */
    setChildren(children: VNode<NavigatorButton>[]) {
        if (this.props.type === NavigatorSlotType.EXTRA) {
            this.setState({children});
        }
    }

    addChild(child: VNode<NavigatorButton>) {
        if (this.props.type === NavigatorSlotType.EXTRA) {
            this.setState(state => ({children: [...state.children, child]}));
        }
    }

    removeChildren() {
        this.setChildren([]);
    }

    render() {
        if (this.props.type === NavigatorSlotType.MAIN) {
            return <div class="slot slot-main">{this.props.children}</div>;
        }
        return <div class="slot">
            {this.state.children}
            {this.state.children.length > 0 && <div class="separator" aria-hidden="true" />}
        </div>;
    }
}
