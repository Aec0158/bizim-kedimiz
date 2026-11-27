import { HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { background, containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, resizable, tint, widgetURL } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';
import type { CalendarCard, CardTimeline, CareCard, StreakCard } from './companionCards';

const streakLayout = (props: CardTimeline<StreakCard>) => {
  'widget';
  const card = props.frames?.[0]?.data;
  const ink = card?.mood === 'soon' ? '#5D2030' : '#492C25';
  const paper = card?.mood === 'done' ? '#FFD687' : card?.mood === 'soon' ? '#FFB1A2' : '#FCE8D2';
  return <VStack spacing={4} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), containerBackground(paper, 'widget'), widgetURL('bizimkedimiz://widget/streak')]}>
    <Text modifiers={[font({ size: 13, weight: 'heavy' }), foregroundStyle(ink), lineLimit(1)]}>Ortak Seri</Text>
    <HStack spacing={4}>
      {card?.art ? <Image uiImage={card.art} modifiers={[resizable(), frame({ width: 46, height: 46 })]}/>
        : <Text modifiers={[font({ size: 31 })]}>🔥</Text>}
      <VStack spacing={0}>
        <Text modifiers={[font({ size: (card?.count.length ?? 0) > 3 ? 19 : 28, weight: 'heavy' }), foregroundStyle(ink), lineLimit(1)]}>{card?.count ?? '—'}</Text>
        <Text modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle(ink)]}>gün</Text>
      </VStack>
    </HStack>
    <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle(ink), lineLimit(2)]}>{card?.caption ?? 'Oyunu aç, seriyi gör'}</Text>
  </VStack>;
};

const careLayout = (props: CardTimeline<CareCard>) => {
  'widget';
  const card = props.frames?.[0]?.data;
  const needs = [
    ['Tokluk', '🍲', '#FFD893'],
    ['Mutluluk', '♥', '#FBB8C9'],
    ['Enerji', '☾', '#C1D6FC'],
  ];
  return <VStack alignment="leading" spacing={9} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), containerBackground('#23473F', 'widget'), widgetURL('bizimkedimiz://widget/care')]}>
    <HStack>
      <Text modifiers={[font({ size: 17, weight: 'heavy' }), foregroundStyle('#FFF5E8')]}>Bakım Nabzı</Text>
      <Spacer/>
      <Text modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle('#C7E3D9'), lineLimit(1)]}>{card?.name ?? ''}</Text>
    </HStack>
    <HStack spacing={12}>
      {needs.map(([label, icon, color], i) => (
        <VStack alignment="leading" spacing={3} key={label} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          <Text modifiers={[font({ size: 16, weight: 'heavy' }), foregroundStyle(color), lineLimit(1)]}>{`${icon} ${card ? '%'+card.scores[i] : '—'}`}</Text>
          <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle('#FFF5E8')]}>{label}</Text>
          <ProgressView value={(card?.scores[i] ?? 0) / 100} modifiers={[tint(color)]}/>
        </VStack>
      ))}
    </HStack>
    <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle('#D8ECE5'), lineLimit(1)]}>{card?.caption ?? 'Bakımı görmek için oyunu aç'}</Text>
  </VStack>;
};

const calendarLayout = (props: CardTimeline<CalendarCard>) => {
  'widget';
  const card = props.frames?.[0]?.data;
  return <VStack alignment="leading" spacing={9} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity }), containerBackground('#F9E1DB', 'widget'), widgetURL('bizimkedimiz://widget/streak')]}>
    <HStack>
      <Text modifiers={[font({ size: 17, weight: 'heavy' }), foregroundStyle('#642C4D')]}>Pati Takvimi</Text>
      <Spacer/>
      {card && <Text modifiers={[font({ size: 11, weight: 'bold' }), foregroundStyle('#783959')]}>{`${card.complete}/7 ortak gün`}</Text>}
    </HStack>
    {card && <HStack spacing={3}>
      {card.days.map(({ label, count }, i) => (
        <VStack spacing={3} key={label} modifiers={[frame({ maxWidth: Infinity })]}>
          <Text modifiers={[font({ size: 14, weight: 'heavy' }), frame({ width: 28, height: 26 }),
            foregroundStyle(count === 2 ? '#FFFFFF' : '#642C4D'), background(count === 2 ? '#783959' : count === 1 ? '#EDB8AB' : '#FFF2EE'), cornerRadius(8)]}>{count === 2 ? '✓' : count === 1 ? '½' : count === 0 ? '○' : '—'}</Text>
          <Text modifiers={[font({ size: 10, weight: i === 6 ? 'heavy' : 'medium' }), foregroundStyle('#642C4D')]}>{label}</Text>
        </VStack>
      ))}
    </HStack>}
    <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle('#642C4D'), lineLimit(1)]}>{card?.caption ?? 'Takvimi görmek için oyunu aç'}</Text>
  </VStack>;
};

export const streakWidget = createWidget<CardTimeline<StreakCard>>('BizimKedimizStreak', streakLayout, {});
export const careWidget = createWidget<CardTimeline<CareCard>>('BizimKedimizCare', careLayout, {});
export const calendarWidget = createWidget<CardTimeline<CalendarCard>>('BizimKedimizCalendar', calendarLayout, {});
