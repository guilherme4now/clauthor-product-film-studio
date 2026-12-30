import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { BrandToolNavigation } from '@/components/brand-launch/brand-tool-navigation';

afterEach(cleanup);
describe('Persistent brand solutions navigation', () => {
  const props = { active: 'artes' as const, influencerEnabled: true, officialLogo: true, identitySaved: true, mockupCount: 3, siteStatus: 'draft' as const, onSelect: vi.fn(), onAdvanced: vi.fn() };
  it('exposes all enabled primary solutions, with honest persisted states even in posts', () => {
    render(<BrandToolNavigation {...props} />);
    const primary=within(screen.getByRole('group',{name:'Ferramentas da marca'}));
    expect(primary.getAllByRole('button')).toHaveLength(5);
    expect(primary.getByRole('button',{name:'15 postagens',pressed:true})).toBeInTheDocument();
    expect(primary.getByRole('button',{name:'Logo, Logo enviado'})).toBeInTheDocument();
    expect(primary.getByRole('button',{name:'Mockups, 3 salvos'})).toBeInTheDocument();
    expect(primary.getByRole('button',{name:'Site, Rascunho salvo'})).toBeInTheDocument();
    fireEvent.click(primary.getByRole('button',{name:'Site, Rascunho salvo'}));
    expect(props.onSelect).toHaveBeenCalledWith('website');
    fireEvent.click(screen.getByRole('button',{name:'Vídeo publicitário'}));
    expect(props.onSelect).toHaveBeenCalledWith('commercial');
    expect(props.onAdvanced).not.toHaveBeenCalled();
  });
  it('does not show unavailable influencers or imply unsaved outputs', () => {
    render(<BrandToolNavigation {...props} influencerEnabled={false} mockupCount={0} officialLogo={false} identitySaved={false} siteStatus={undefined} />);
    const primary=within(screen.getByRole('group',{name:'Ferramentas da marca'}));
    expect(primary.queryByRole('button',{name:'Influencer IA'})).not.toBeInTheDocument();
    expect(primary.getByRole('button',{name:'Logo'})).toBeInTheDocument();
    expect(primary.getByRole('button',{name:'Site'})).toBeInTheDocument();
    expect(screen.queryByText('Publicado')).not.toBeInTheDocument();
  });
  it('explains what will happen when navigating away during a batch', () => {
    render(<BrandToolNavigation {...props} campaignActivity="batch" />);
    expect(screen.getByRole('status')).toHaveTextContent(/pausado após a arte atual/);
    expect(screen.getByRole('button',{name:/Mockups/})).toBeEnabled();
  });
});
