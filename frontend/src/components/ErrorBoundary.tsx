import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Card } from '@/src/components/Card';
import { Txt } from '@/src/components/Txt';
import { Button } from '@/src/components/Button';
import { colors, spacing } from '@/src/theme';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  recover = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Card variant="elevated" style={styles.card}>
            <Txt variant="h3" style={{ textAlign: 'center' }}>Something went wrong</Txt>
            <Txt variant="bodyMd" color={colors.textSecondary} style={{ textAlign: 'center', marginTop: spacing.sm }}>
              An unexpected error occurred. Please try again.
            </Txt>
            <Button title="Try again" onPress={this.recover} style={{ marginTop: spacing.lg }} />
          </Card>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    alignItems: 'center',
  },
});
